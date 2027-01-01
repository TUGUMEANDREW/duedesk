package app.cairn.tracker;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.Signature;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Looper;
import android.webkit.WebView;

import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowActivity;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.lang.reflect.Method;

/** The app's Java on the real Android classes of several versions. Pages and downloads are not run here. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = {24, 26, 30, 35, 36}, manifest = Config.NONE)
public class AppTest {
    private static final String LINK = "https://claude.ai/artifact/AbCdEf123456";
    private static final Signature OURS = new Signature("aabbcc");
    private static final Signature OTHER = new Signature("ddeeff");

    private Context app;
    private PackageManager pm;
    private String me;

    @Before
    public void setUp() {
        app = RuntimeEnvironment.getApplication();
        pm = app.getPackageManager();
        me = app.getPackageName();
        PackageInfo p = shadowOf(pm).getInternalMutablePackageInfo(me);
        p.versionCode = 30600;
        p.signatures = new Signature[] {OURS};
    }

    /** Calls a method of the bridge the way a page does. */
    private static Object call(MainActivity a, String name, Object... args) throws Exception {
        Object host = shadowOf(web(a)).getJavascriptInterface("CairnHost");
        assertNotNull("the bridge is there", host);
        for (Method m : host.getClass().getDeclaredMethods()) {
            if (m.getName().equals(name) && m.getParameterTypes().length == args.length) {
                assertNotNull(name + " is offered to the page", m.getAnnotation(android.webkit.JavascriptInterface.class));
                m.setAccessible(true);
                Object r = m.invoke(host, args);
                shadowOf(Looper.getMainLooper()).idle();
                return r;
            }
        }
        throw new AssertionError("no " + name);
    }

    private static WebView web(Activity a) {
        return (WebView) ((android.view.ViewGroup) a.findViewById(android.R.id.content)).getChildAt(0);
    }

    private static String said(Activity a) {
        shadowOf(Looper.getMainLooper()).idle();
        return shadowOf(web(a)).getLastLoadedUrl();
    }

    private static MainActivity open(Intent i) {
        return (i == null ? Robolectric.buildActivity(MainActivity.class) : Robolectric.buildActivity(MainActivity.class, i)).setup().get();
    }

    private void addBrowser(String pkg) {
        android.content.ComponentName n = new android.content.ComponentName(pkg, pkg + ".Main");
        ActivityInfo ai = new ActivityInfo();
        ai.packageName = pkg;
        ai.name = n.getClassName();
        ai.exported = true;
        ai.applicationInfo = new android.content.pm.ApplicationInfo();
        ai.applicationInfo.packageName = pkg;
        shadowOf(pm).addOrUpdateActivity(ai);
        IntentFilter f = new IntentFilter(Intent.ACTION_VIEW);
        f.addCategory(Intent.CATEGORY_BROWSABLE);
        f.addCategory(Intent.CATEGORY_DEFAULT);
        f.addDataScheme("https");
        shadowOf(pm).addIntentFilterForActivity(n, f);
    }

    private File file(String pkg, int code, Signature sign) throws Exception {
        File apk = ApkProvider.apk(app);
        apk.getParentFile().mkdirs();
        try (FileOutputStream o = new FileOutputStream(apk)) {
            o.write(new byte[] {1, 2, 3});
        }
        if (pkg != null) {
            PackageInfo p = new PackageInfo();
            p.packageName = pkg;
            p.versionCode = code;
            p.signatures = new Signature[] {sign};
            p.applicationInfo = new android.content.pm.ApplicationInfo();
            p.applicationInfo.packageName = pkg;
            shadowOf(pm).setPackageArchiveInfo(apk.getPath(), p);
        }
        return apk;
    }

    @Test
    public void namesUsedAsTextExist() throws Exception {
        assertNotNull(Bundle.class.getMethod("putBinder", String.class, android.os.IBinder.class));
        assertEquals("android.intent.action.INSTALL_PACKAGE", Intent.ACTION_INSTALL_PACKAGE);
        assertEquals("android.intent.extra.RETURN_RESULT", Intent.EXTRA_RETURN_RESULT);
        assertEquals("android.settings.MANAGE_UNKNOWN_APP_SOURCES", android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
        assertNotNull(android.view.Window.class.getMethod("setStatusBarColor", int.class));
        if (Build.VERSION.SDK_INT >= 26) {
            assertEquals(boolean.class, PackageManager.class.getMethod("canRequestPackageInstalls").getReturnType());
        }
    }

    @Test
    public void theScreenIsLocalAndOffline() {
        MainActivity a = open(null);
        WebView w = web(a);
        assertEquals("file:///android_asset/app/index.html", said(a));
        assertTrue(w.getSettings().getJavaScriptEnabled());
        assertTrue(w.getSettings().getBlockNetworkLoads());
        assertFalse(w.getSettings().getAllowFileAccess());
        assertFalse(w.getSettings().getAllowContentAccess());
        /* only our own pages stay inside; anything else leaves the app or goes nowhere */
        android.webkit.WebViewClient c = shadowOf(w).getWebViewClient();
        assertFalse(c.shouldOverrideUrlLoading(w, "file:///android_asset/app/index.html#x"));
        assertTrue(c.shouldOverrideUrlLoading(w, "file:///sdcard/x.html"));
        assertNull(shadowOf(a).getNextStartedActivity());
        assertTrue(c.shouldOverrideUrlLoading(w, "intent://x#Intent;end"));
        assertNull(shadowOf(a).getNextStartedActivity());
    }

    @Test
    public void opensYourDueDeskInTheBrowser() throws Exception {
        MainActivity a = open(null);
        addBrowser("org.example.browser");
        assertEquals(true, call(a, "openTab", LINK));
        Intent i = shadowOf(a).getNextStartedActivity();
        assertEquals(Intent.ACTION_VIEW, i.getAction());
        assertEquals(LINK, i.getDataString());
        assertEquals("org.example.browser", i.getPackage());
        assertTrue("a Custom Tab", i.hasExtra("android.support.customtabs.extra.SESSION"));
        assertTrue(i.hasExtra("android.support.customtabs.extra.TOOLBAR_COLOR"));
    }

    @Test
    public void opensNothingElse() throws Exception {
        MainActivity a = open(null);
        addBrowser("org.example.browser");
        for (String u : new String[] {"https://evil.example/", "https://claude.ai.evil.example/x", "https://claude.ai@evil.example/x", "http://claude.ai/x", "javascript:alert(1)", "file:///x", "", null}) {
            assertEquals(String.valueOf(u), false, call(a, "openTab", u));
        }
        assertNull(shadowOf(a).getNextStartedActivity());
    }

    @Test
    public void saysSoWhenThereIsNoBrowser() throws Exception {
        shadowOf(RuntimeEnvironment.getApplication()).checkActivities(true);
        MainActivity a = open(null);
        assertEquals(false, call(a, "openTab", LINK));
    }

    @Test
    public void aLinkFromThePageArrivesOnce() throws Exception {
        LinkActivity door = Robolectric.buildActivity(LinkActivity.class, new Intent(Intent.ACTION_VIEW, Uri.parse("duedesk://link?u=" + Uri.encode(LINK)))).create().get();
        assertTrue(door.isFinishing());
        Intent go = shadowOf(door).getNextStartedActivity();
        assertEquals(MainActivity.class.getName(), go.getComponent().getClassName());
        MainActivity a = open(go);
        assertEquals(LINK, call(a, "takeLink"));
        assertEquals("", call(a, "takeLink"));
        assertNull("the link alone opens nothing", shadowOf(a).getNextStartedActivity());
    }

    @Test
    public void aLinkReachesTheAppThatIsOpenAlready() throws Exception {
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        assertEquals("", call(c.get(), "takeLink"));
        c.newIntent(new Intent(app, MainActivity.class).putExtra(MainActivity.LINK, LINK));
        assertTrue(said(c.get()).contains("D.hostLink()"));
        assertEquals(LINK, call(c.get(), "takeLink"));
    }

    @Test
    public void otherAddressesAreNoLink() throws Exception {
        for (String u : new String[] {"other://link?u=x", "duedesk://else?u=x", "duedesk:link?u=x", "duedesk://link"}) {
            LinkActivity door = Robolectric.buildActivity(LinkActivity.class, new Intent(Intent.ACTION_VIEW, Uri.parse(u))).create().get();
            assertFalse(u, shadowOf(door).getNextStartedActivity().hasExtra(MainActivity.LINK));
        }
    }

    @Test
    public void theClipboardIsReadAndCutShort() throws Exception {
        MainActivity a = open(null);
        assertEquals("", call(a, "clip"));
        ClipboardManager cm = (ClipboardManager) app.getSystemService(Context.CLIPBOARD_SERVICE);
        cm.setPrimaryClip(ClipData.newPlainText("x", LINK));
        assertEquals(LINK, call(a, "clip"));
        cm.setPrimaryClip(ClipData.newPlainText("x", new String(new char[9000]).replace('\0', 'a')));
        assertEquals(4000, ((String) call(a, "clip")).length());
    }

    @Test
    public void installsACheckedNewerDueDesk() throws Exception {
        MainActivity a = open(null);
        file(me, 30700, OURS);
        assertTrue(((String) call(a, "appInfo")).contains("\"code\":30600"));
        assertTrue(((String) call(a, "appInfo")).contains("\"ready\":30700"));
        call(a, "updInstall");
        ShadowActivity.IntentForResult i = shadowOf(a).getNextStartedActivityForResult();
        assertEquals("content://app.cairn.tracker.apk/DueDesk-update.apk", i.intent.getDataString());
        assertEquals("application/vnd.android.package-archive", i.intent.getType());
        assertTrue((i.intent.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0);
        assertTrue(i.intent.getBooleanExtra(Intent.EXTRA_RETURN_RESULT, false));
        shadowOf(a).receiveResult(i.intent, Activity.RESULT_CANCELED, null);
        assertTrue(said(a), said(a).contains("D.hostUpd('back',0,0)"));
    }

    private void refused(int why, String pkg, int code, Signature sign) throws Exception {
        MainActivity a = open(null);
        file(pkg, code, sign);
        assertTrue(((String) call(a, "appInfo")).contains("\"ready\":0"));
        call(a, "updInstall");
        assertNull(shadowOf(a).getNextStartedActivityForResult());
        assertTrue(said(a), said(a).contains("D.hostUpd('fail'," + why + ",0)"));
    }

    @Test
    public void refusesAnotherApp() throws Exception {
        refused(4, "org.example.other", 30700, OURS);
    }

    @Test
    public void refusesAnotherKey() throws Exception {
        refused(4, me, 30700, OTHER);
    }

    @Test
    public void refusesTheSameVersion() throws Exception {
        refused(5, me, 30600, OURS);
    }

    @Test
    public void refusesAnOlderVersion() throws Exception {
        refused(5, me, 30500, OURS);
    }

    @Test
    public void refusesWhatIsNoApp() throws Exception {
        refused(3, null, 0, null);
    }

    @Test
    public void startingClearsAwayOldDownloads() throws Exception {
        File apk = file(me, 30700, OURS);
        File left = new File(apk.getParentFile(), "download.tmp");
        assertTrue(left.createNewFile());
        open(null);
        assertTrue("a newer one that waits is kept", apk.exists());
        assertFalse(left.exists());
        file(me, 30600, OURS);
        open(null);
        assertFalse("one that is in by now goes", apk.exists());
    }

    @Test
    public void asksAndroidForItsSwitch() throws Exception {
        MainActivity a = open(null);
        call(a, "updAllow");
        ShadowActivity.IntentForResult i = shadowOf(a).getNextStartedActivityForResult();
        assertEquals("android.settings.MANAGE_UNKNOWN_APP_SOURCES", i.intent.getAction());
        assertEquals("package:" + me, i.intent.getDataString());
        if (Build.VERSION.SDK_INT >= 26) {
            assertTrue(((String) call(a, "appInfo")).contains("\"allowed\":false"));
            shadowOf(a).receiveResult(i.intent, Activity.RESULT_CANCELED, null);
            assertTrue(said(a), said(a).contains("D.hostUpd('allow',0,0)"));
            shadowOf(pm).setCanRequestPackageInstalls(true);
            assertTrue(((String) call(a, "appInfo")).contains("\"allowed\":true"));
            call(a, "updAllow");
            shadowOf(a).receiveResult(shadowOf(a).getNextStartedActivityForResult().intent, Activity.RESULT_CANCELED, null);
            assertTrue(said(a), said(a).contains("D.hostUpd('allow',1,0)"));
        } else {
            assertTrue(((String) call(a, "appInfo")).contains("\"allowed\":true"));
        }
    }

    @Test
    public void theInstallerMayReadOneFile() throws Exception {
        file(me, 30700, OURS);
        ApkProvider p = Robolectric.setupContentProvider(ApkProvider.class, "app.cairn.tracker.apk");
        assertNotNull(p.openFile(ApkProvider.FILE, "r"));
        assertEquals(ApkProvider.TYPE, p.getType(ApkProvider.FILE));
        Cursor c = p.query(ApkProvider.FILE, null, null, null, null);
        assertTrue(c.moveToFirst());
        assertEquals("DueDesk-update.apk", c.getString(0));
        assertEquals(3, c.getLong(1));
        for (String[] bad : new String[][] {{ApkProvider.FILE.toString(), "w"}, {ApkProvider.FILE.toString(), "rw"}, {"content://app.cairn.tracker.apk/../databases/x", "r"}, {"content://app.cairn.tracker.apk/other", "r"}}) {
            try {
                p.openFile(Uri.parse(bad[0]), bad[1]);
                fail(bad[0] + " " + bad[1]);
            } catch (FileNotFoundException expected) {
                // that is right
            }
        }
        assertEquals(0, p.query(Uri.parse("content://app.cairn.tracker.apk/other"), null, null, null, null).getCount());
    }

    @Test
    public void tellsThePageWhenAndroidBroughtItBack() throws Exception {
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        assertEquals(true, call(c.get(), "fresh"));
        MainActivity again = Robolectric.buildActivity(MainActivity.class).setup(new Bundle()).get();
        assertEquals(false, call(again, "fresh"));
    }

    private static void result(MainActivity a, String req, Uri u) throws Exception {
        Method m = MainActivity.class.getDeclaredMethod("onActivityResult", int.class, int.class, Intent.class);
        m.setAccessible(true);
        java.lang.reflect.Field f = MainActivity.class.getDeclaredField(req);
        f.setAccessible(true);
        m.invoke(a, f.getInt(null), u == null ? Activity.RESULT_CANCELED : Activity.RESULT_OK, u == null ? null : new Intent().setData(u));
        shadowOf(Looper.getMainLooper()).idle();
    }

    /** "Back up now", Android's file window opens, Android ends DueDesk behind it (little memory), the person presses Save there. */
    @Test
    public void aBackupReachesItsFileWhenAndroidEndedTheAppMeanwhile() throws Exception {
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        String all = "{\"all\":\"my tasks \u00e9 \ud83d\ude42\"}";
        call(c.get(), "save", "duedesk-backup.json", all);
        File kept = new File(app.getCacheDir(), "save.txt");
        assertTrue(kept.isFile());
        c.pause().stop().destroy();
        MainActivity again = Robolectric.buildActivity(MainActivity.class).setup(new Bundle()).get();
        Uri u = Uri.parse("content://files.example/backup");
        java.io.ByteArrayOutputStream file = new java.io.ByteArrayOutputStream();
        shadowOf(again.getContentResolver()).registerOutputStream(u, file);
        result(again, "REQ_SAVE", u);
        assertEquals(all, new String(file.toByteArray(), "UTF-8"));
        assertFalse("nothing stays behind", kept.exists());
        /* the page that asked is gone, the new one is still loading: it takes the answer when it is ready, once */
        assertEquals("file:///android_asset/app/index.html", said(again));
        assertEquals("{\"saved\":1}", call(again, "late"));
        assertEquals("", call(again, "late"));
        /* from then on the page hears it at once, as always */
        call(again, "save", "b.json", "{}");
        result(again, "REQ_SAVE", null);
        assertTrue(said(again), said(again).contains("D.hostSaved(false)"));
        assertFalse(kept.exists());
    }

    @Test
    public void aFileChosenMeanwhileWaitsForTheNewPage() throws Exception {
        MainActivity again = Robolectric.buildActivity(MainActivity.class).setup(new Bundle()).get();
        Uri u = Uri.parse("content://files.example/old");
        shadowOf(again.getContentResolver()).registerInputStream(u, new java.io.ByteArrayInputStream("{\"a\":1}".getBytes("UTF-8")));
        result(again, "REQ_OPEN", u);
        assertEquals("{\"import\":0}", call(again, "late"));
        assertEquals("{\"a\":1}", call(again, "takeImport"));
    }

    /** A start by the person is a new beginning: a file that was never given a place is not kept. */
    @Test
    public void aFreshStartKeepsNoOldFile() throws Exception {
        MainActivity a = open(null);
        call(a, "save", "b.json", "{}");
        open(null);
        assertFalse(new File(app.getCacheDir(), "save.txt").exists());
    }

    /** The old page would go on behind the new one, with its own clock. */
    @Test
    public void thePageEndsWithItsScreen() {
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        WebView old = web(c.get());
        c.pause().stop().destroy();
        assertTrue(shadowOf(old).wasDestroyCalled());
    }

    /** Before Android 8 the buttons at the bottom are always white. */
    @Test
    public void theButtonsAtTheBottomCanBeSeen() throws Exception {
        MainActivity a = open(null);
        call(a, "bars", "#183DAA", "#F6F8FE", true, false);
        assertEquals(Build.VERSION.SDK_INT < 26 ? 0xFF000000 : 0xFFF6F8FE, a.getWindow().getNavigationBarColor());
    }

    /** Android must not start the screen again for these: a half-typed task would be gone. */
    @Test
    public void darkModeAndTextSizeReachThePage() throws Exception {
        MainActivity a = open(null);
        android.content.res.Configuration now = new android.content.res.Configuration(a.getResources().getConfiguration());
        now.uiMode = android.content.res.Configuration.UI_MODE_NIGHT_YES;
        now.fontScale = 1.3f;
        a.onConfigurationChanged(now);
        assertTrue(said(a), said(a).contains("D.hostDark(true)"));
        assertEquals(130, web(a).getSettings().getTextZoom());
        now.uiMode = android.content.res.Configuration.UI_MODE_NIGHT_NO;
        a.onConfigurationChanged(now);
        assertTrue(said(a), said(a).contains("D.hostDark(false)"));
    }

    private static String imported(byte[] what) throws Exception {
        MainActivity a = open(null);
        Uri u = Uri.parse("content://files.example/x" + (what == null ? 0 : what.length));
        if (what != null) {
            shadowOf(a.getContentResolver()).registerInputStream(u, new java.io.ByteArrayInputStream(what));
        } else {
            shadowOf(a.getContentResolver()).registerInputStreamSupplier(u, () -> {
                throw new IllegalStateException("gone");
            });
        }
        for (Method m : MainActivity.class.getDeclaredMethods()) {
            if (m.getName().equals("onActivityResult")) {
                m.setAccessible(true);
                java.lang.reflect.Field f = MainActivity.class.getDeclaredField("REQ_OPEN");
                f.setAccessible(true);
                m.invoke(a, f.getInt(null), Activity.RESULT_OK, new Intent().setData(u));
            }
        }
        return said(a);
    }

    @Test
    public void saysWhyAFileGaveNothing() throws Exception {
        assertTrue(imported("{}".getBytes("UTF-8")).contains("D.hostImport(0)"));
        assertTrue(imported(new byte[65 * 1024 * 1024]).contains("D.hostImport(1)"));
        assertTrue(imported(null).contains("D.hostImport(2)"));
    }

    private static int turn() throws Exception {
        java.lang.reflect.Field f = MainActivity.class.getDeclaredField("turn");
        f.setAccessible(true);
        return f.getInt(null);
    }

    @Test
    public void onlyItsOwnScreenEndsADownload() throws Exception {
        ActivityController<MainActivity> c = Robolectric.buildActivity(MainActivity.class).setup();
        int was = turn();
        Intent icon = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        ActivityController<MainActivity> twin = Robolectric.buildActivity(MainActivity.class, icon);
        shadowOf(twin.get()).setIsTaskRoot(false);
        twin.create();
        assertTrue("a second copy closes at once", twin.get().isFinishing());
        twin.destroy();
        assertEquals("and leaves the download alone", was, turn());
        call(c.get(), "updStop");
        assertEquals("Cancel ends it", was + 1, turn());
        c.pause().stop().destroy();
        assertEquals("so does the end of the screen", was + 2, turn());
    }
}
