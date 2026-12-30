package app.cairn.tracker;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * DueDesk for Android (package app.cairn.tracker, kept from 2.1 so updates install over it): one screen that shows the bundled web app.
 * Everything is loaded from the app's own files. The app asks for no permissions and cannot go online.
 */
public class MainActivity extends Activity {
    private static final String HOME = "file:///android_asset/app/index.html";
    private static final String BASE = "file:///android_asset/app/";
    private static final int REQ_SAVE = 4101;
    private static final int REQ_OPEN = 4102;
    private static final int REQ_IMAGE = 4103;
    private static final int MAX_IMPORT = 32 * 1024 * 1024;
    private static final int MAX_IMAGE = 1024 * 1024;

    private WebView web;
    private volatile String pendingSave;
    private volatile String pendingImport;
    private volatile String pendingImage;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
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
    public void onBackPressed() {
        js("window.D&&D.hostBack?D.hostBack():CairnHost.exit()");
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = (result == RESULT_OK && data != null) ? data.getData() : null;
        if (request == REQ_SAVE) {
            String text = pendingSave;
            pendingSave = null;
            /* called off counts as not saved: the page waits for this answer before it replaces anything */
            boolean ok = uri != null && text != null && write(uri, text);
            js("window.D&&D.hostSaved&&D.hostSaved(" + (ok ? "true" : "false") + ")");
        } else if (request == REQ_OPEN) {
            if (uri == null) {
                return;
            }
            pendingImport = read(uri);
            js("window.D&&D.hostImport&&D.hostImport()");
        } else if (request == REQ_IMAGE) {
            if (uri == null) {
                return;
            }
            pendingImage = readImage(uri);
            js("window.D&&D.hostImage&&D.hostImage()");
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
                    return null;
                }
            }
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
        if (web != null) {
            web.loadUrl("javascript:void(" + code + ")");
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
                        startActivityForResult(i, REQ_SAVE);
                    } catch (Exception e) {
                        pendingSave = null;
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
                        android.view.Window w = getWindow();
                        android.view.Window.class.getMethod("setStatusBarColor", int.class).invoke(w, android.graphics.Color.parseColor(status));
                        android.view.Window.class.getMethod("setNavigationBarColor", int.class).invoke(w, android.graphics.Color.parseColor(nav));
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
    }
}
