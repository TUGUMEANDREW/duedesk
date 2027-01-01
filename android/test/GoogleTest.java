package app.cairn.tracker;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** A pretend Google plays the server. Run with run.sh. LIVE_GOOGLE=<refresh token> tries the real one with a sheet of its own, which it puts in the bin. */
public class GoogleTest {
    static int pass;
    static int fail;

    static void ok(String what, boolean good) {
        if (good) {
            pass++;
        } else {
            fail++;
            System.out.println("FAIL " + what);
        }
    }

    static class Server implements Google.Net {
        final List<Google.Answer> next = new ArrayList<Google.Answer>();
        final List<String> asked = new ArrayList<String>();
        boolean off;

        Server say(int code, String body) {
            next.add(new Google.Answer(code, body));
            return this;
        }

        @Override
        public Google.Answer call(String method, String url, String type, String key, String body) throws IOException {
            asked.add(method + " " + url + " [" + key + "] " + body);
            if (off) {
                throw new IOException("offline");
            }
            return next.isEmpty() ? new Google.Answer(500, "{}") : next.remove(0);
        }

        String last() {
            return asked.isEmpty() ? "" : asked.get(asked.size() - 1);
        }
    }

    static class Memory implements Google.Store {
        final Map<String, String> all = new HashMap<String, String>();

        @Override
        public String get(String name) {
            return all.get(name);
        }

        @Override
        public void put(String name, String value) {
            if (value == null) {
                all.remove(name);
            } else {
                all.put(name, value);
            }
        }
    }

    static final String SHEET = "1nztxlUBNZUYh4PktGxEl7JNRXA8d3YmiIhyPsIZETEY";

    public static void main(String[] args) throws Exception {
        Server s = new Server();
        Memory m = new Memory();
        Google g = new Google(s, m, "my.id", "my-secret");
        ok("an app without its number does nothing", !new Google(s, m, "", "").usable() && new Google(s, m, "", "").run("start", "", "").code == 400 && s.asked.isEmpty());

        s.say(200, "{\n  \"device_code\": \"AH-1\\/x\",\n  \"user_code\": \"ABC-DEF-GHI\",\n  \"expires_in\": 1800,\n  \"interval\": 5,\n  \"verification_url\": \"https://www.google.com/device\"\n}");
        String t = g.run("start", "", "").toString();
        ok("the code for the person comes back", t.equals("200\n{\"user_code\":\"ABC-DEF-GHI\",\"interval\":5,\"expires_in\":1800}"));
        ok("the code of the device stays here", "AH-1/x".equals(m.get("device")) && !t.contains("AH-1"));
        ok("only the one permission is asked for", s.last().startsWith("POST https://oauth2.googleapis.com/device/code ") && s.last().endsWith("client_id=my.id&scope=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive.file"));
        s.say(428, "{\"error\": \"authorization_pending\"}").say(403, "{\"error\": \"slow_down\"}");
        ok("not yet, and slower", g.run("poll", "", "").body.contains("\"wait\"") && g.run("poll", "", "").body.contains("\"slow\"") && !g.signed());
        s.off = true;
        ok("no internet while waiting", g.run("poll", "", "").toString().equals("0\n") && m.get("device") != null);
        s.off = false;
        s.say(200, "{\"access_token\": \"acc-1\", \"expires_in\": 3599, \"refresh_token\": \"1//ref\", \"scope\": \"https://www.googleapis.com/auth/drive.file\", \"token_type\": \"Bearer\"}");
        t = g.run("poll", "", "").toString();
        ok("signed in, and no key in the answer", t.equals("200\n{\"state\":\"ok\"}") && g.signed() && "1//ref".equals(m.get("refresh")) && m.get("device") == null);

        s.say(200, "{\"spreadsheetId\": \"" + SHEET + "\"}");
        t = g.run("make", "DueDesk \"sync\" \\ \u00e9", "").toString();
        ok("the sheet is made", t.equals("200\n{\"id\":\"" + SHEET + "\"}") && s.last().contains("[acc-1]") && s.last().contains("\"title\":\"DueDesk \\\"sync\\\" \\\\ \u00e9\""));
        s.say(200, "{\"valueRanges\":[]}");
        g.run("get", SHEET, "[\"info!A1:A6\",\"docs!A2:L40\",\"docs!A1:C\"]");
        ok("three places are read in one call", s.last().startsWith("GET https://sheets.googleapis.com/v4/spreadsheets/" + SHEET + "/values:batchGet?ranges=info%21A1%3AA6&ranges=docs%21A2%3AL40&ranges=docs%21A1%3AC ["));
        int n = s.asked.size();
        for (String bad : new String[] {"[\"other!A1\"]", "[\"info!A1&key=1\"]", "[\"'My sheet'!A1\"]", "[]", "", null}) {
            ok("a place that is not ours: " + bad, g.run("get", SHEET, bad).code == 400);
        }
        for (String bad : new String[] {"", "short", SHEET + "/x", "../../../../../../../../../../etc", null}) {
            ok("not the number of a sheet: " + bad, g.run("get", bad, "[\"info!A1\"]").code == 400 && g.run("put", bad, "[]").code == 400 && g.run("bin", bad, "").code == 400);
        }
        ok("a word that is not known", g.run("delete", SHEET, "[]").code == 400 && g.run("put", SHEET, "{}").code == 400);
        ok("and none of that went out", s.asked.size() == n);
        s.say(200, "{}").say(200, "{}").say(200, "{}");
        g.run("put", SHEET, "[{\"range\":\"info!A3\",\"values\":[[\"~x\"]]}]");
        ok("written as it is, never as a formula", s.last().contains("values:batchUpdate") && s.last().endsWith("{\"valueInputOption\":\"RAW\",\"data\":[{\"range\":\"info!A3\",\"values\":[[\"~x\"]]}]}"));
        g.run("add", SHEET, "[[\"~a\"]]");
        ok("added under the last row", s.last().contains("/values/docs%21A1:append?valueInputOption=RAW&insertDataOption=OVERWRITE") && s.last().endsWith("{\"values\":[[\"~a\"]]}"));
        g.run("bin", SHEET, "");
        ok("the bin, not a deletion for good", s.last().startsWith("PATCH https://www.googleapis.com/drive/v3/files/" + SHEET) && s.last().endsWith("{\"trashed\":true}"));

        s.say(401, "{}").say(200, "{\"access_token\": \"acc-2\", \"expires_in\": 3599}").say(200, "{\"valueRanges\":[]}");
        ok("a key that ended is renewed by itself", g.run("get", SHEET, "[\"info!A1\"]").code == 200 && s.last().contains("[acc-2]"));
        s.say(403, "{\"error\":{\"status\":\"PERMISSION_DENIED\",\"message\":\"Quota exceeded for quota metric\"}}").say(403, "{\"error\":{\"message\":\"The caller does not have permission\"}}");
        ok("too many calls are told apart from a closed file", g.run("get", SHEET, "[\"info!A1\"]").code == 429 && g.run("get", SHEET, "[\"info!A1\"]").code == 403);
        g = new Google(s, m, "my.id", "my-secret");
        s.say(503, "<html>").say(400, "{\"error\": \"invalid_grant\", \"error_description\": \"Token has been expired or revoked.\"}");
        ok("Google is away: the sign-in stays", g.run("get", SHEET, "[\"info!A1\"]").code == 503 && g.signed());
        ok("Google ended the sign-in: the person signs in again", g.run("get", SHEET, "[\"info!A1\"]").code == 401 && !g.signed() && g.run("find", "", "").code == 401);
        s.say(200, "{\"device_code\":\"d\",\"user_code\":\"X\"}").say(200, "{\"access_token\":\"a\",\"refresh_token\":\"r\",\"expires_in\":3599,\"scope\":\"openid\"}");
        g.run("start", "", "");
        ok("without the permission it does not count as signed in", g.run("poll", "", "").body.contains("denied") && !g.signed());
        s.say(200, "{\"device_code\":\"d\",\"user_code\":\"X\"}").say(403, "{\"error\":\"access_denied\"}");
        g.run("start", "", "");
        ok("Cancel at Google", g.run("poll", "", "").body.contains("denied") && m.get("device") == null && g.run("poll", "", "").body.contains("expired"));
        /* the clock of the phone against the one of Google: the page needs it only when they are far apart */
        ok("no clock without a word from Google", g.clock().equals(""));
        s.next.add(new Google.Answer(200, "{\"device_code\":\"d\",\"user_code\":\"X\"}", -86400000L));
        g.run("start", "", "");
        g.run("drop", "", "");
        g.run("poll", "", "");
        s.say(500, "{}");
        g.run("start", "", "");
        ok("how far the clocks are apart, kept when an answer says nothing", g.clock().equals(",\"skew\":-86400000"));
        /* a code that waits is known to the next start of the app, until it is used, called off or too old */
        ok("no code waits", g.waiting().equals(""));
        s.say(200, "{\"device_code\":\"d\",\"user_code\":\"AB-CD\",\"expires_in\":900}");
        g.run("start", "", "");
        Google later = new Google(s, m, "my.id", "my-secret");
        ok("a code waits for the next start", later.waiting().matches(",\"code\":\"AB-CD\",\"left\":(899|900)"));
        int asked = s.asked.size();
        ok("called off: it is gone, and Google is not asked", later.run("drop", "", "").code == 200 && later.waiting().equals("") && m.get("device") == null && later.run("poll", "", "").body.contains("expired") && s.asked.size() == asked);
        s.say(200, "{\"device_code\":\"d\",\"user_code\":\"AB-CD\"}");
        g.run("start", "", "");
        m.put("till", String.valueOf(System.currentTimeMillis() - 1000));
        ok("too old: no longer offered, and cleared", g.waiting().equals("") && g.run("poll", "", "").body.contains("expired") && m.get("device") == null && m.get("code") == null && m.get("till") == null);
        m.put("device", "left by 3.8");
        ok("a code of 3.8, which kept no time, is too old", g.waiting().equals("") && g.run("poll", "", "").body.contains("expired") && m.get("device") == null);
        m.put("refresh", "1//z+z");
        s.say(200, "{}");
        g.run("out", "", "");
        ok("signing out takes the permission back", !g.signed() && s.last().startsWith("POST https://oauth2.googleapis.com/revoke") && s.last().endsWith("token=1%2F%2Fz%2Bz"));
        ok("only Google's three hosts", Links.isGoogle("https://sheets.googleapis.com/v4") && !Links.isGoogle("http://sheets.googleapis.com/") && !Links.isGoogle("https://sheets.googleapis.com.evil.example/") && !Links.isGoogle("https://evil@www.googleapis.com/") && !Links.isGoogle("https://www.googleapis.com:8443/"));
        ok("text with signs", Google.text("{\"a\":\"x\\u00e9\\n\\\"\"}", "a").equals("x\u00e9\n\"") && Google.text("{}", "a").equals("") && Google.quote("a\u0001\"").equals("\"a\\u0001\\\"\""));

        if (System.getenv("LIVE_GOOGLE") != null) {
            Memory k = new Memory();
            k.put("refresh", System.getenv("LIVE_GOOGLE"));
            Google r = new Google(new Google.Https(), k, System.getenv("LIVE_ID"), System.getenv("LIVE_SECRET"));
            Google.Answer made = r.run("make", "DueDesk Java test (made-up)", "");
            String id = Google.text(made.body, "id");
            String row = "[\"~tasks/T1\",\"~sum\",\"~who\",\"~{\\\"t\\\":\\\"=1+1 0012 \u00e9 \ud83d\ude42\\\"}\"]";
            ok("live: made", made.code == 200 && id.length() > 20);
            ok("live: written", r.run("put", id, "[{\"range\":\"info!A1:A2\",\"values\":[[\"~duedesk-sync 1\"],[\"~link\"]]},{\"range\":\"docs!A1:D1\",\"values\":[" + row + "]}]").code == 200);
            ok("live: added twice", r.run("add", id, "[" + row + "]").code == 200 && r.run("add", id, "[" + row + "," + row + "]").code == 200);
            Google.Answer got = r.run("get", id, "[\"info!A1:A6\",\"docs!A1:C\",\"docs!A4:L4\"]");
            ok("live: read as written", got.code == 200 && got.body.replaceAll("\\s", "").contains("=1+10012\u00e9\ud83d\ude42") && got.body.split("~tasks/T1", -1).length == 6);
            ok("live: found by its name only when it is one of ours", r.run("find", "", "").code == 200);
            ok("live: in the bin", r.run("bin", id, "").code == 200);
        }
        System.out.println(pass + " passed, " + fail + " failed");
        System.exit(fail == 0 ? 0 : 1);
    }
}
