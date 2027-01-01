package app.cairn.tracker;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.ResolveInfo;
import android.os.Looper;
import android.webkit.WebView;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.TimeUnit;

/** The bridge between the screens and Google.java, on the real Android classes. Google itself is played by a few lines here. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = {24, 26, 30, 35, 36}, manifest = Config.NONE)
public class GoogleAppTest {
    private static final String SHEET = "1nztxlUBNZUYh4PktGxEl7JNRXA8d3YmiIhyPsIZETEY";

    /** The app, with a pretend line to Google. */
    public static class Main extends MainActivity {
        @Override
        Google.Net net() {
            return new Google.Net() {
                @Override
                public Google.Answer call(String method, String url, String type, String key, String body) {
                    if (url.endsWith("/device/code")) {
                        return new Google.Answer(200, "{\"device_code\":\"dev\",\"user_code\":\"ABCD-EFGH\"}");
                    }
                    if (url.endsWith("/token")) {
                        return new Google.Answer(200, "{\"access_token\":\"a\",\"refresh_token\":\"kept-here\",\"expires_in\":3600,\"scope\":\"" + Google.SCOPE + "\"}");
                    }
                    if (url.contains("batchGet")) {
                        return new Google.Answer(200, "{\"valueRanges\":[{\"values\":[[\"~it's \\\"quoted\\\" \u00e9\"]]}]}");
                    }
                    throw new IllegalStateException("a fault inside");
                }
            };
        }
    }

    private static Object call(MainActivity a, String name, Object... args) throws Exception {
        Class<?> c = Class.forName("app.cairn.tracker.MainActivity$Host");
        Constructor<?> k = c.getDeclaredConstructors()[0];
        k.setAccessible(true);
        Object host = k.newInstance(k.getParameterCount() == 1 ? new Object[] {a} : new Object[] {a, null});
        for (Method m : c.getDeclaredMethods()) {
            if (m.getName().equals(name)) {
                assertTrue(name + " is open to the page", m.isAnnotationPresent(android.webkit.JavascriptInterface.class));
                m.setAccessible(true);
                return m.invoke(host, args);
            }
        }
        throw new NoSuchMethodException(name);
    }

    private static String ask(MainActivity a, int id, String op, String x, String y) throws Exception {
        call(a, "g", id, op, x, y);
        Field f = MainActivity.class.getDeclaredField("LINE");
        f.setAccessible(true);
        ((ExecutorService) f.get(null)).submit(new Runnable() {
            @Override
            public void run() {
            }
        }).get(5, TimeUnit.SECONDS);
        shadowOf(Looper.getMainLooper()).idle();
        Field w = MainActivity.class.getDeclaredField("web");
        w.setAccessible(true);
        assertEquals("javascript:void(window.D&&D.hostG&&D.hostG(" + id + "))", shadowOf((WebView) w.get(a)).getLastLoadedUrl());
        return (String) call(a, "gTake", id);
    }

    @Test
    public void signsInAndReads() throws Exception {
        Main a = Robolectric.buildActivity(Main.class).setup().get();
        assertEquals("{\"keys\":true,\"signed\":false}", call(a, "gState"));
        assertEquals("200\n{\"user_code\":\"ABCD-EFGH\",\"interval\":5,\"expires_in\":1800}", ask(a, 1, "start", "", ""));
        assertEquals("an answer is handed over once", "", call(a, "gTake", 1));
        /* Android ends the app while the person is on Google's page: the next start knows the code that waits */
        String next = (String) call(Robolectric.buildActivity(Main.class).setup().get(), "gState");
        assertTrue(next, next.matches("\\{\"keys\":true,\"signed\":false,\"code\":\"ABCD-EFGH\",\"left\":1(799|800)\\}"));
        assertEquals("200\n{\"state\":\"ok\"}", ask(a, 2, "poll", "", ""));
        assertEquals("{\"keys\":true,\"signed\":true}", call(a, "gState"));
        assertTrue(ask(a, 3, "get", SHEET, "[\"info!A1:A6\"]").startsWith("200\n{\"valueRanges\":[{\"values\":[[\"~it's"));
        assertEquals("a fault does not end the app", "0\n", ask(a, 4, "bin", SHEET, ""));
        /* the sign-in is kept for the next start, in the file that backups leave out */
        SharedPreferences p = a.getSharedPreferences("google", Context.MODE_PRIVATE);
        assertEquals("kept-here", p.getString("refresh", null));
        assertEquals("{\"keys\":true,\"signed\":true}", call(Robolectric.buildActivity(Main.class).setup().get(), "gState"));
    }

    @Test
    public void opensGooglesPageAndCopiesTheCode() throws Exception {
        Main a = Robolectric.buildActivity(Main.class).setup().get();
        ResolveInfo r = new ResolveInfo();
        r.activityInfo = new ActivityInfo();
        r.activityInfo.packageName = "com.android.chrome";
        r.activityInfo.name = "Main";
        IntentFilter f = new IntentFilter(Intent.ACTION_VIEW);
        f.addCategory(Intent.CATEGORY_BROWSABLE);
        f.addCategory(Intent.CATEGORY_DEFAULT);
        f.addDataScheme("https");
        android.content.ComponentName c = new android.content.ComponentName("com.android.chrome", "com.android.chrome.Main");
        shadowOf(a.getPackageManager()).addActivityIfNotPresent(c);
        shadowOf(a.getPackageManager()).addIntentFilterForActivity(c, f);
        assertEquals(true, call(a, "gOpen"));
        Intent i = shadowOf(a).getNextStartedActivity();
        assertEquals("https://www.google.com/device", i.getDataString());
        assertEquals("com.android.chrome", i.getPackage());
        assertEquals(true, call(a, "gCopy", "ABCD-EFGH"));
        assertEquals("ABCD-EFGH", ((ClipboardManager) a.getSystemService(Context.CLIPBOARD_SERVICE)).getPrimaryClip().getItemAt(0).getText().toString());
        assertEquals("only a code is copied", false, call(a, "gCopy", "a text with spaces"));
        assertEquals(false, call(a, "openTab", "https://www.google.com/device"));
    }
}
