package app.cairn.tracker;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.Signature;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * DueDesk for Android (package app.cairn.tracker, kept from 2.1 so updates install over it): one screen that shows the bundled web app.
 * Everything is loaded from the app's own files, and the screens stay offline (setBlockNetworkLoads). Two permissions: internet, used only by
 * Updater to reach GitHub and by Google to keep one sheet in the person's own Drive in step, once they signed in; and install packages, used only
 * to hand a newer DueDesk to Android's own installer, which asks the person.
 * A phone linked to a DueDesk inside Claude opens that page in the phone's browser; this app cannot read it.
 */
public class MainActivity extends Activity {
    private static final String HOME = "file:///android_asset/app/index.html";
    private static final String BASE = "file:///android_asset/app/";
    private static final int REQ_SAVE = 4101;
    private static final int REQ_OPEN = 4102;
    private static final int REQ_IMAGE = 4103;
    private static final int MAX_IMPORT = 32 * 1024 * 1024;
    private static final int MAX_IMAGE = 1024 * 1024;
    private static final int REQ_ALLOW = 4104;
    private static final int REQ_INSTALL = 4105;
    private static final long MAX_FILE = 200L * 1024 * 1024;
    private static final long MAX_APK = 64L * 1024 * 1024;
    /** The extra under which LinkActivity hands over a link. */
    static final String LINK = "app.cairn.tracker.LINK";

    private WebView web;
    private volatile String pendingSave;
    private volatile String pendingImport;
    private volatile String pendingImage;
    private volatile String pendingLink;
    private volatile String pendingRelease;
    private volatile boolean fresh;
    /** Android can end the screen while its file window is open. The answer then comes to the next screen, whose page did not ask: it waits here for late(). */
    private volatile String late = "";
    private volatile boolean looked;
    private int asked;
    /** Calls to Google go one after the other, off the screen's thread. Their answers wait here until the page takes them. */
    private static final ExecutorService LINE = Executors.newSingleThreadExecutor();
    private final Map<Integer, String> answers = new ConcurrentHashMap<Integer, String>();
    private Google google;
    /** The number of the download that counts. Cancel, a new download and the end of the screen each make the one before it stop, without a word. */
    private static volatile int turn;
    /** Why the last chosen file gave nothing: 0 it did, 1 too large, 2 it could not be read. */
    private int readWhy;
    private volatile int barColor = 0xFF1D4ED8;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Intent start = getIntent();
        /* some launchers and the installer's "Open" start a second copy on top of the first: keep the first */
        if (!isTaskRoot() && start != null && Intent.ACTION_MAIN.equals(start.getAction()) && start.hasCategory(Intent.CATEGORY_LAUNCHER)) {
            finish();
            return;
        }
        fresh = state == null;
        pendingLink = start == null || state != null ? null : start.getStringExtra(LINK);
        if (fresh) {
            kept().delete();
        }
        tidy();
        google = new Google(net(), store(), Keys.ID, Keys.SECRET);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSaveFormData(false);
        s.setBlockNetworkLoads(true);

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null && url.startsWith(BASE)) {
                    return false;
                }
                openOutside(url);
                return true;
            }
        });
        web.addJavascriptInterface(new Host(), "CairnHost");

        web.loadUrl(HOME);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        String link = i == null ? null : i.getStringExtra(LINK);
        if (link != null) {
            pendingLink = link;
            js("window.D&&D.hostLink&&D.hostLink()");
        }
    }

    /** Light or dark, the size of letters, the language: Android would start the screen again for each, and a half-typed task would be gone. */
    @Override
    public void onConfigurationChanged(Configuration now) {
        super.onConfigurationChanged(now);
        if (web == null) {
            return;
        }
        if (now.fontScale > 0) {
            web.getSettings().setTextZoom(Math.round(now.fontScale * 100));
        }
        boolean dark = (now.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        js("window.D&&D.hostDark&&D.hostDark(" + dark + ")");
    }

    @Override
    protected void onDestroy() {
        /* a second copy that closed at once never had a page, so the download is not its own */
        if (web != null) {
            next();
            /* without this the old page goes on behind the new one, with its own clock and its own copy of the tasks */
            WebView old = web;
            web = null;
            ((android.view.ViewGroup) old.getParent()).removeView(old);
            old.destroy();
        }
        super.onDestroy();
    }

    private static synchronized int next() {
        return ++turn;
    }

    @Override
    public void onBackPressed() {
        js("window.D&&D.hostBack?D.hostBack():CairnHost.exit()");
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = (result == RESULT_OK && data != null) ? data.getData() : null;
        if (request == REQ_SAVE) {
            String text = pendingSave != null ? pendingSave : kept().isFile() ? read(Uri.fromFile(kept())) : "";
            pendingSave = null;
            kept().delete();
            /* called off counts as not saved: the page waits for this answer before it replaces anything */
            boolean ok = uri != null && text.length() > 0 && write(uri, text);
            answer(request, "saved", ok ? 1 : 0, "window.D&&D.hostSaved&&D.hostSaved(" + (ok ? "true" : "false") + ")");
        } else if (request == REQ_OPEN) {
            if (uri == null) {
                return;
            }
            pendingImport = read(uri);
            answer(request, "import", readWhy, "window.D&&D.hostImport&&D.hostImport(" + readWhy + ")");
        } else if (request == REQ_IMAGE) {
            if (uri == null) {
                return;
            }
            pendingImage = readImage(uri);
            answer(request, "image", 1, "window.D&&D.hostImage&&D.hostImage()");
        } else if (request == REQ_ALLOW) {
            tell("allow", mayInstall() ? 1 : 0, 0);
        } else if (request == REQ_INSTALL) {
            /* a finished update ends this app, so coming back here means that it did not go in */
            tell("back", 0, 0);
        }
    }

    /** The page that asked hears it at once. A page that started after it was asked takes it with late(). */
    private synchronized void answer(int request, String what, int n, String code) {
        if (!fresh && !looked && asked != request) {
            late = "{\"" + what + "\":" + n + "}";
        } else {
            js(code);
        }
    }

    /** A file that is being saved, in the app's private cache until Android's window has given it a place. */
    private File kept() {
        return new File(getCacheDir(), "save.txt");
    }

    private void keep(String text) {
        try {
            OutputStream out = new java.io.FileOutputStream(kept());
            try {
                out.write(text.getBytes("UTF-8"));
            } finally {
                out.close();
            }
        } catch (Exception e) {
            /* no room: then it is only in memory, as before */
            kept().delete();
        }
    }

    private boolean write(Uri uri, String text) {
        OutputStream out = null;
        try {
            /* "wt" empties the file first. Without it, a shorter backup over a longer one leaves the old end behind and cannot be read again */
            try {
                out = getContentResolver().openOutputStream(uri, "wt");
            } catch (Exception e) {
                out = getContentResolver().openOutputStream(uri, "w");
            }
            if (out == null) {
                return false;
            }
            out.write(text.getBytes("UTF-8"));
            out.flush();
            return true;
        } catch (Exception e) {
            return false;
        } finally {
            if (out != null) {
                try {
                    out.close();
                } catch (Exception ignored) {
                    // nothing more to do
                }
            }
        }
    }

    private String read(Uri uri) {
        byte[] all = bytes(uri, MAX_IMPORT);
        try {
            return all == null ? "" : new String(all, "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    /** A picture for the logo, handed to the page as a data address. Anything that is not a picture, or is over 1 MB, comes back empty. */
    private String readImage(Uri uri) {
        String type = getContentResolver().getType(uri);
        if (type == null || !(type.equals("image/png") || type.equals("image/jpeg") || type.equals("image/webp") || type.equals("image/svg+xml"))) {
            return "";
        }
        byte[] all = bytes(uri, MAX_IMAGE);
        return all == null || all.length == 0 ? "" : "data:" + type + ";base64," + Base64.encodeToString(all, Base64.NO_WRAP);
    }

    private byte[] bytes(Uri uri, int max) {
        InputStream in = null;
        readWhy = 2;
        try {
            in = getContentResolver().openInputStream(uri);
            if (in == null) {
                return null;
            }
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[16384];
            int n;
            while ((n = in.read(chunk)) > 0) {
                buf.write(chunk, 0, n);
                if (buf.size() > max) {
                    readWhy = 1;
                    return null;
                }
            }
            readWhy = 0;
            return buf.toByteArray();
        } catch (Exception e) {
            return null;
        } finally {
            if (in != null) {
                try {
                    in.close();
                } catch (Exception ignored) {
                    // nothing more to do
                }
            }
        }
    }

    private void js(final String code) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web != null) {
                    web.loadUrl("javascript:void(" + code + ")");
                }
            }
        });
    }

    /** Tells the page how the update goes: one of our own words and two numbers, so nothing from the internet ever becomes code. */
    private void tell(String what, long a, long b) {
        js("window.D&&D.hostUpd&&D.hostUpd('" + what + "'," + a + "," + b + ")");
    }

    /* ---------- the DueDesk inside Claude, in the phone's own browser ---------- */

    /** The browser the person uses. Naming it keeps the Claude app from taking the address, which it may not know how to show. */
    private String browser() {
        PackageManager pm = getPackageManager();
        Intent any = new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com/"));
        any.addCategory(Intent.CATEGORY_BROWSABLE);
        ResolveInfo one = pm.resolveActivity(any, PackageManager.MATCH_DEFAULT_ONLY);
        if (one != null && one.activityInfo != null && !"android".equals(one.activityInfo.packageName) && !one.activityInfo.packageName.contains("resolver")) {
            return one.activityInfo.packageName;
        }
        List<ResolveInfo> all = pm.queryIntentActivities(any, 0);
        String first = null;
        for (ResolveInfo r : all) {
            if (r.activityInfo == null) {
                continue;
            }
            if ("com.android.chrome".equals(r.activityInfo.packageName)) {
                return r.activityInfo.packageName;
            }
            if (first == null) {
                first = r.activityInfo.packageName;
            }
        }
        return first;
    }

    /** A Custom Tab: a tab of the browser that belongs to this app and closes back into it. A browser that does not know them opens a normal tab. */
    private Intent tab(String url, String browser) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        Bundle b = new Bundle();
        try {
            /* the key has to be there, with nothing in it: that is what makes it a Custom Tab */
            Bundle.class.getMethod("putBinder", String.class, IBinder.class).invoke(b, "android.support.customtabs.extra.SESSION", null);
        } catch (Throwable e) {
            // an ordinary tab, then
        }
        i.putExtras(b);
        i.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", barColor);
        i.putExtra("android.support.customtabs.extra.TITLE_VISIBILITY", 1);
        if (browser != null) {
            i.setPackage(browser);
        }
        return i;
    }

    private boolean show(String url) {
        String b = browser();
        for (final Intent i : new Intent[] {tab(url, b), b == null ? null : tab(url, null)}) {
            if (i == null) {
                continue;
            }
            try {
                startActivity(i);
                return true;
            } catch (Exception e) {
                // the next one, if there is one
            }
        }
        return false;
    }

    /* ---------- the sheet in the person's own Google Drive (Google.java) ---------- */

    Google.Net net() {
        return new Google.Https();
    }

    /** The sign-in stays in this app's private settings, and out of backups (res/xml/backup.xml and extraction.xml). */
    private Google.Store store() {
        final SharedPreferences p = getSharedPreferences("google", MODE_PRIVATE);
        return new Google.Store() {
            @Override
            public String get(String name) {
                return p.getString(name, null);
            }

            @Override
            public void put(String name, String value) {
                SharedPreferences.Editor e = p.edit();
                if (value == null) {
                    e.remove(name);
                } else {
                    e.putString(name, value);
                }
                e.commit();
            }
        };
    }

    /* ---------- a newer DueDesk ---------- */

    private int installed() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    /** From Android 8 on, each app needs the person's word before it may start an installation. */
    private boolean mayInstall() {
        if (Build.VERSION.SDK_INT < 26) {
            return true;
        }
        try {
            return (Boolean) PackageManager.class.getMethod("canRequestPackageInstalls").invoke(getPackageManager());
        } catch (Throwable e) {
            return true;
        }
    }

    /** Clears away what an earlier download left, and the file of an update that is in by now. */
    private void tidy() {
        File[] all = ApkProvider.apk(this).getParentFile().listFiles();
        for (File f : all == null ? new File[0] : all) {
            if (!f.equals(ApkProvider.apk(this)) || check(f) != 0) {
                f.delete();
            }
        }
    }

    /**
     * 0 when the file is a newer DueDesk, signed with the key of this one. Else 3 not an app, 4 another app or another key, 5 not newer.
     * Android checks key and version again and refuses by itself; this is here to say it in plain words before it comes to that.
     */
    private int check(File apk) {
        PackageManager pm = getPackageManager();
        PackageInfo file = apk.isFile() ? pm.getPackageArchiveInfo(apk.getPath(), PackageManager.GET_SIGNATURES) : null;
        if (file == null) {
            return 3;
        }
        if (!getPackageName().equals(file.packageName)) {
            return 4;
        }
        if (file.versionCode <= installed()) {
            return 5;
        }
        try {
            Signature[] mine = pm.getPackageInfo(getPackageName(), PackageManager.GET_SIGNATURES).signatures;
            if (file.signatures != null && file.signatures.length > 0 && mine != null && mine.length > 0) {
                Set<Signature> a = new HashSet<Signature>(Arrays.asList(mine));
                Set<Signature> b = new HashSet<Signature>(Arrays.asList(file.signatures));
                if (!a.equals(b)) {
                    return 4;
                }
            }
        } catch (Exception e) {
            // Android's own check decides
        }
        return 0;
    }

    /** Fetches the file, takes the app out of a release zip, checks it, and only then puts it where the installer may read it. */
    private void fetch(String url, final int mine) {
        File apk = ApkProvider.apk(this);
        File dir = apk.getParentFile();
        File down = new File(dir, "download" + mine + ".tmp");
        File part = new File(dir, "app" + mine + ".part");
        int why = 0;
        try {
            dir.mkdirs();
            if (dir.getUsableSpace() < 30L * 1024 * 1024) {
                throw new Updater.Fail(Updater.SPACE);
            }
            new Updater(new Updater.Https()).file(url, down, MAX_FILE, new Updater.Progress() {
                private long last;

                @Override
                public void at(long got, long all) {
                    long now = System.currentTimeMillis();
                    if (mine == turn && (now - last >= 300 || got == all)) {
                        last = now;
                        tell("down", got / 1024, Math.max(0, all) / 1024);
                    }
                }

                @Override
                public boolean stopped() {
                    return mine != turn;
                }
            });
            if (mine == turn) {
                tell("test", 0, 0);
            }
            if (url.toLowerCase(java.util.Locale.ROOT).endsWith(".apk")) {
                down.renameTo(part);
            } else {
                Updater.apkFrom(down, part, MAX_APK);
            }
            why = check(part);
            if (why == 0 && mine == turn && !part.renameTo(apk)) {
                why = 2;
            }
        } catch (Updater.Fail e) {
            why = e.why == Updater.SPACE ? 2 : e.why == Updater.NOAPK ? 3 : e.why == Updater.STOP ? 6 : e.why == Updater.BIG ? 7 : 1;
        } catch (Exception e) {
            why = 1;
        }
        down.delete();
        part.delete();
        if (mine != turn) {
            return;
        }
        if (why == 0) {
            tell("ready", 0, 0);
        } else {
            tell("fail", why, 0);
        }
    }

    private void openOutside(String url) {
        if (url == null) {
            return;
        }
        String low = url.toLowerCase();
        if (!(low.startsWith("https://") || low.startsWith("http://") || low.startsWith("mailto:") || low.startsWith("tel:"))) {
            return;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception e) {
            // no app on this phone can open the link
        }
    }

    /** The few things the web app cannot do by itself inside an Android app. */
    private final class Host {
        @JavascriptInterface
        public void save(final String name, final String text) {
            keep(text == null ? "" : text);
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    pendingSave = text == null ? "" : text;
                    try {
                        Intent i = new Intent("android.intent.action.CREATE_DOCUMENT");
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        String file = name == null || name.length() == 0 ? "duedesk-backup.json" : name;
                        i.setType(file.toLowerCase().endsWith(".csv") ? "text/csv" : "application/json");
                        i.putExtra(Intent.EXTRA_TITLE, file);
                        asked = REQ_SAVE;
                        startActivityForResult(i, REQ_SAVE);
                    } catch (Exception e) {
                        pendingSave = null;
                        kept().delete();
                        js("window.D&&D.hostSaved&&D.hostSaved(false)");
                    }
                }
            });
        }

        /** Paints the phone's status bar and navigation bar in the colours the person chose in Settings. */
        @JavascriptInterface
        public void bars(final String status, final String nav, final boolean lightNav, final boolean lightStatus) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        barColor = android.graphics.Color.parseColor(status);
                        android.view.Window w = getWindow();
                        android.view.Window.class.getMethod("setStatusBarColor", int.class).invoke(w, android.graphics.Color.parseColor(status));
                        /* before Android 8 the buttons at the bottom are always white */
                        android.view.Window.class.getMethod("setNavigationBarColor", int.class).invoke(w, lightNav && Build.VERSION.SDK_INT < 26 ? 0xFF000000 : android.graphics.Color.parseColor(nav));
                        android.view.View v = w.getDecorView();
                        int flags = v.getSystemUiVisibility();
                        flags = lightStatus ? (flags | 0x2000) : (flags & ~0x2000);   // dark icons on a light status bar
                        flags = lightNav ? (flags | 0x10) : (flags & ~0x10);          // dark buttons on a light navigation bar
                        v.setSystemUiVisibility(flags);
                    } catch (Throwable e) {
                        // keep the colours the app started with
                    }
                }
            });
        }

        @JavascriptInterface
        public void pick() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent i = new Intent("android.intent.action.OPEN_DOCUMENT");
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType("*/*");
                        asked = REQ_OPEN;
                        startActivityForResult(i, REQ_OPEN);
                    } catch (Exception e) {
                        pendingImport = null;
                        js("window.D&&D.hostImport&&D.hostImport()");
                    }
                }
            });
        }

        @JavascriptInterface
        public String takeImport() {
            String t = pendingImport;
            pendingImport = null;
            return t == null ? "" : t;
        }

        /** Lets the person choose a picture for the logo. The page then calls takeImage(). */
        @JavascriptInterface
        public void pickImage() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent i = new Intent("android.intent.action.OPEN_DOCUMENT");
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType("image/*");
                        asked = REQ_IMAGE;
                        startActivityForResult(i, REQ_IMAGE);
                    } catch (Exception e) {
                        pendingImage = null;
                        js("window.D&&D.hostImage&&D.hostImage()");
                    }
                }
            });
        }

        @JavascriptInterface
        public String takeImage() {
            String t = pendingImage;
            pendingImage = null;
            return t == null ? "" : t;
        }

        @JavascriptInterface
        public void exit() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    moveTaskToBack(true);
                }
            });
        }

        @JavascriptInterface
        public String platform() {
            return "android";
        }

        /** Opens the DueDesk inside Claude. False when this phone has no browser for it. */
        @JavascriptInterface
        public boolean openTab(String url) {
            return Links.isPage(url) && show(url);
        }

        /** keys: this app was built with its number at Google. signed: the person signed in on this phone. */
        @JavascriptInterface
        public String gState() {
            return "{\"keys\":" + google.usable() + ",\"signed\":" + google.signed() + google.waiting() + google.clock() + "}";
        }

        /** Starts one of the few things Google.run knows. D.hostG(id) says when the answer is there, and gTake(id) hands it over once. */
        @JavascriptInterface
        public void g(final int id, final String op, final String a, final String b) {
            LINE.execute(new Runnable() {
                @Override
                public void run() {
                    String t;
                    try {
                        t = google.run(op, a, b).toString();
                    } catch (Throwable e) {
                        t = "0\n";
                    }
                    answers.put(id, t);
                    js("window.D&&D.hostG&&D.hostG(" + id + ")");
                }
            });
        }

        @JavascriptInterface
        public String gTake(int id) {
            String t = answers.remove(id);
            return t == null ? "" : t;
        }

        /** Google's own page for the code, in the phone's browser. */
        @JavascriptInterface
        public boolean gOpen() {
            return show(Google.PAGE);
        }

        /** Puts the code on the clipboard. */
        @JavascriptInterface
        public boolean gCopy(String code) {
            if (code == null || !code.matches("[A-Za-z0-9-]{4,20}")) {
                return false;
            }
            try {
                ((ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("code", code));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        /** False when Android ended this app while its tab was open and has now brought it back. */
        @JavascriptInterface
        public boolean fresh() {
            return fresh;
        }

        /** What the file window answered to a page that Android ended meanwhile, once: {"saved":1}, {"import":0} or {"image":1}, with the numbers of D.hostSaved and D.hostImport. */
        @JavascriptInterface
        public String late() {
            synchronized (MainActivity.this) {
                looked = true;
                String t = late;
                late = "";
                return t;
            }
        }

        /** The link that came from outside, once. */
        @JavascriptInterface
        public String takeLink() {
            String t = pendingLink;
            pendingLink = null;
            return t == null ? "" : t;
        }

        /** The text on the clipboard. Read only when the person presses Paste. */
        @JavascriptInterface
        public String clip() {
            try {
                ClipData c = ((ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE)).getPrimaryClip();
                CharSequence t = c == null || c.getItemCount() == 0 ? null : c.getItemAt(0).coerceToText(MainActivity.this);
                String text = t == null ? "" : t.toString();
                return text.length() > 4000 ? text.substring(0, 4000) : text;
            } catch (Exception e) {
                return "";
            }
        }

        /** code: the version of this app. ready: the version of a checked file that waits to be installed. allowed: Android lets this app ask to install. */
        @JavascriptInterface
        public String appInfo() {
            File apk = ApkProvider.apk(MainActivity.this);
            int ready = 0;
            if (apk.isFile() && check(apk) == 0) {
                PackageInfo p = getPackageManager().getPackageArchiveInfo(apk.getPath(), 0);
                ready = p == null ? 0 : p.versionCode;
            }
            return "{\"code\":" + installed() + ",\"sdk\":" + Build.VERSION.SDK_INT + ",\"allowed\":" + mayInstall() + ",\"ready\":" + ready + "}";
        }

        /** Asks GitHub for the newest release. The answer waits in takeRel(). */
        @JavascriptInterface
        public void updCheck(final String repo) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    try {
                        pendingRelease = new Updater(new Updater.Https()).latest(repo);
                        tell("rel", 200, 0);
                    } catch (Updater.Fail e) {
                        tell("rel", 0, e.why);
                    } catch (Exception e) {
                        tell("rel", 0, Updater.NET);
                    }
                }
            }).start();
        }

        @JavascriptInterface
        public String takeRel() {
            String t = pendingRelease;
            pendingRelease = null;
            return t == null ? "" : t;
        }

        @JavascriptInterface
        public void updGet(final String url) {
            final int mine = next();
            new Thread(new Runnable() {
                @Override
                public void run() {
                    fetch(url, mine);
                }
            }).start();
        }

        @JavascriptInterface
        public void updStop() {
            next();
        }

        /** Android's own switch "Allow from this source", for this app. */
        @JavascriptInterface
        public void updAllow() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        startActivityForResult(new Intent("android.settings.MANAGE_UNKNOWN_APP_SOURCES", Uri.parse("package:" + getPackageName())), REQ_ALLOW);
                    } catch (Exception e) {
                        tell("fail", 8, 0);
                    }
                }
            });
        }

        /** Hands the checked file to Android's installer, which asks the person. */
        @JavascriptInterface
        public void updInstall() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    int why = check(ApkProvider.apk(MainActivity.this));
                    if (why != 0) {
                        tell("fail", why, 0);
                        return;
                    }
                    for (String action : new String[] {"android.intent.action.INSTALL_PACKAGE", Intent.ACTION_VIEW}) {
                        Intent i = new Intent(action);
                        i.setDataAndType(ApkProvider.FILE, ApkProvider.TYPE);
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        i.putExtra("android.intent.extra.RETURN_RESULT", true);
                        try {
                            startActivityForResult(i, REQ_INSTALL);
                            return;
                        } catch (Exception e) {
                            // the other way of asking
                        }
                    }
                    tell("fail", 8, 0);
                }
            });
        }
    }
}
