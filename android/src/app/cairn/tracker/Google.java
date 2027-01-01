package app.cairn.tracker;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The phone's half of the sync (app/js/61-sync.js): signs in to Google with a code that the person types on Google's own page, and reads and writes the one
 * sheet this app made. The permission it asks for (drive.file) opens nothing else in the person's Drive. The screens can start only the few things in run();
 * the keys to Google never reach them. Plain Java, so it is tested without a phone (android/test).
 */
final class Google {
    static final String SCOPE = "https://www.googleapis.com/auth/drive.file";
    static final String PAGE = "https://www.google.com/device";
    private static final String AUTH = "https://oauth2.googleapis.com/";
    private static final String SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
    private static final String DRIVE = "https://www.googleapis.com/drive/v3/files";
    private static final String FORM = "application/x-www-form-urlencoded";
    private static final String JSON = "application/json; charset=utf-8";
    private static final Pattern RANGE = Pattern.compile("(info|docs|run)![A-Z]{1,2}\\d{0,6}(:[A-Z]{1,2}\\d{0,6})?");
    private static final Pattern QUOTED = Pattern.compile("\"([^\"\\\\]*)\"");
    private static final int MAX = 48 * 1024 * 1024;

    /** One answer: 0 when nothing came back at all. */
    static final class Answer {
        final int code;
        final String body;
        /** How far the clock of Google was ahead of this phone's, in milliseconds. Null when Google did not say. */
        final Long ahead;

        Answer(int code, String body) {
            this(code, body, null);
        }

        Answer(int code, String body, Long ahead) {
            this.code = code;
            this.body = body == null ? "" : body;
            this.ahead = ahead;
        }

        @Override
        public String toString() {
            return code + "\n" + body;
        }
    }

    interface Net {
        Answer call(String method, String url, String type, String key, String body) throws IOException;
    }

    /** Where the sign-in is kept: the private settings of this app. A null value removes the entry. */
    interface Store {
        String get(String name);

        void put(String name, String value);
    }

    /** The real connection. */
    static final class Https implements Net {
        @Override
        public Answer call(String method, String url, String type, String key, String body) throws IOException {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            try {
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(20000);
                c.setReadTimeout(60000);
                c.setUseCaches(false);
                c.setRequestProperty("User-Agent", "DueDesk");
                c.setRequestProperty("Accept", "application/json");
                if (key != null) {
                    c.setRequestProperty("Authorization", "Bearer " + key);
                }
                /* the connection of older Androids does not know PATCH; Google takes it this way too */
                c.setRequestMethod(method.equals("PATCH") ? "POST" : method);
                if (method.equals("PATCH")) {
                    c.setRequestProperty("X-HTTP-Method-Override", "PATCH");
                }
                if (body != null) {
                    byte[] b = body.getBytes("UTF-8");
                    c.setDoOutput(true);
                    c.setFixedLengthStreamingMode(b.length);
                    c.setRequestProperty("Content-Type", type);
                    c.getOutputStream().write(b);
                    c.getOutputStream().close();
                }
                int code = c.getResponseCode();
                /* read before the body, which can take long */
                Long ahead = c.getDate() > 0 ? Long.valueOf(c.getDate() - System.currentTimeMillis()) : null;
                InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                if (in != null) {
                    byte[] chunk = new byte[16384];
                    int n;
                    while ((n = in.read(chunk)) > 0) {
                        out.write(chunk, 0, n);
                        if (out.size() > MAX) {
                            throw new IOException("too much");
                        }
                    }
                    in.close();
                }
                return new Answer(code, out.toString("UTF-8"), ahead);
            } finally {
                c.disconnect();
            }
        }
    }

    private final Net net;
    private final Store store;
    private final String id;
    private final String secret;
    private String key;
    private long until;
    private volatile Long ahead;

    Google(Net net, Store store, String id, String secret) {
        this.net = net;
        this.store = store;
        this.id = id;
        this.secret = secret;
    }

    private Answer call(String method, String url, String type, String key, String body) throws IOException {
        Answer r = net.call(method, url, type, key, body);
        if (r.ahead != null && r.code == 200) { /* an error page can come from something in between, with a clock of its own */
            ahead = r.ahead;
        }
        return r;
    }

    /** What the page has to know about the clock: ,"skew":-86400000 when this phone's clock is a day ahead. Nothing while it is not known. */
    String clock() {
        Long a = ahead;
        return a == null ? "" : ",\"skew\":" + a;
    }

    /** False in an app that was built without its number at Google. */
    boolean usable() {
        return id.length() > 0 && secret.length() > 0;
    }

    boolean signed() {
        return store.get("refresh") != null;
    }

    /** Does one of the things the screens may ask for. The answer is the code of Google, a line end, and the text of Google. */
    synchronized Answer run(String op, String a, String b) {
        try {
            if (!usable()) {
                return new Answer(400, "{}");
            }
            if ("start".equals(op)) {
                return start();
            }
            if ("poll".equals(op)) {
                return poll();
            }
            if ("drop".equals(op)) {
                forget();
                return new Answer(200, "{}");
            }
            if ("out".equals(op)) {
                return out();
            }
            if ("find".equals(op)) {
                return api("GET", DRIVE + "?pageSize=10&orderBy=" + enc("createdTime desc") + "&fields=" + enc("files(id,name,createdTime)") + "&q="
                        + enc("name contains 'DueDesk sync' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false"), null);
            }
            if ("make".equals(op)) {
                Answer r = api("POST", SHEETS + "?fields=spreadsheetId", "{\"properties\":{\"title\":" + quote(a) + "},\"sheets\":["
                        + "{\"properties\":{\"sheetId\":1,\"title\":\"info\",\"gridProperties\":{\"rowCount\":60,\"columnCount\":2}}},"
                        + "{\"properties\":{\"sheetId\":2,\"title\":\"docs\",\"gridProperties\":{\"rowCount\":300,\"columnCount\":12}}}]}");
                return r.code == 200 ? new Answer(200, "{\"id\":" + quote(text(r.body, "spreadsheetId")) + "}") : r;
            }
            if (a == null || !a.matches("[A-Za-z0-9_-]{20,100}")) {
                return new Answer(400, "{}");
            }
            if ("bin".equals(op)) {
                return api("PATCH", DRIVE + "/" + a + "?fields=id", "{\"trashed\":true}");
            }
            if ("get".equals(op)) {
                StringBuilder q = new StringBuilder();
                Matcher m = QUOTED.matcher(b == null ? "" : b);
                while (m.find()) {
                    if (!RANGE.matcher(m.group(1)).matches()) {
                        return new Answer(400, "{}");
                    }
                    q.append(q.length() == 0 ? "?" : "&").append("ranges=").append(enc(m.group(1)));
                }
                return q.length() == 0 ? new Answer(400, "{}") : api("GET", SHEETS + "/" + a + "/values:batchGet" + q, null);
            }
            if (b == null || !b.startsWith("[")) {
                return new Answer(400, "{}");
            }
            if ("put".equals(op)) {
                return api("POST", SHEETS + "/" + a + "/values:batchUpdate?fields=spreadsheetId", "{\"valueInputOption\":\"RAW\",\"data\":" + b + "}");
            }
            if ("add".equals(op)) {
                return api("POST", SHEETS + "/" + a + "/values/" + enc("docs!A1") + ":append?valueInputOption=RAW&insertDataOption=OVERWRITE&fields=spreadsheetId", "{\"values\":" + b + "}");
            }
            return new Answer(400, "{}");
        } catch (IOException e) {
            return new Answer(0, "");
        }
    }

    /* ---------- signing in, with a code for Google's own page ---------- */

    private Answer start() throws IOException {
        Answer r = call("POST", AUTH + "device/code", FORM, null, "client_id=" + enc(id) + "&scope=" + enc(SCOPE));
        if (r.code != 200) {
            return r;
        }
        /* kept, because Android may end the app while the person is on Google's page */
        long left = number(r.body, "expires_in", 1800);
        store.put("device", text(r.body, "device_code"));
        store.put("code", text(r.body, "user_code"));
        store.put("till", String.valueOf(System.currentTimeMillis() + left * 1000));
        return new Answer(200, "{\"user_code\":" + quote(text(r.body, "user_code")) + ",\"interval\":" + number(r.body, "interval", 5) + ",\"expires_in\":" + left + "}");
    }

    /** The code that still waits for the person's yes at Google, for a page that started again meanwhile: ,"code":"ABCD-EFGH","left":1500. Else nothing. */
    String waiting() {
        String code = store.get("code");
        long left = left();
        return code == null || left <= 0 || signed() ? "" : ",\"code\":" + quote(code) + ",\"left\":" + left;
    }

    /** How many seconds the code still works. */
    private long left() {
        String till = store.get("till");
        long left = store.get("device") == null || till == null ? 0 : (Long.parseLong(till) - System.currentTimeMillis()) / 1000;
        return left > 7200 ? 0 : left;
    }

    private void forget() {
        store.put("device", null);
        store.put("code", null);
        store.put("till", null);
    }

    private Answer poll() throws IOException {
        String device = store.get("device");
        if (left() <= 0) {
            forget();
            return new Answer(200, "{\"state\":\"expired\"}");
        }
        Answer r = call("POST", AUTH + "token", FORM, null, "client_id=" + enc(id) + "&client_secret=" + enc(secret) + "&device_code=" + enc(device)
                + "&grant_type=" + enc("urn:ietf:params:oauth:grant-type:device_code"));
        String state = "wait";
        if (r.code == 200) {
            String refresh = text(r.body, "refresh_token");
            boolean allowed = (" " + text(r.body, "scope") + " ").contains(" " + SCOPE + " ");
            state = refresh.length() > 0 && allowed ? "ok" : "denied";
            if (state.equals("ok")) {
                store.put("refresh", refresh);
                key = text(r.body, "access_token");
                until = System.currentTimeMillis() + (number(r.body, "expires_in", 3600) - 60) * 1000L;
            }
        } else {
            String e = text(r.body, "error");
            state = e.equals("slow_down") ? "slow" : e.equals("access_denied") ? "denied" : e.equals("expired_token") || e.equals("invalid_grant") ? "expired" : "wait";
        }
        if (!state.equals("wait") && !state.equals("slow")) {
            forget();
        }
        return new Answer(200, "{\"state\":\"" + state + "\"}");
    }

    private Answer out() {
        String refresh = store.get("refresh");
        store.put("refresh", null);
        forget();
        key = null;
        if (refresh != null) {
            try {
                call("POST", AUTH + "revoke", FORM, null, "token=" + enc(refresh));
            } catch (IOException e) {
                // it is gone from this phone; the person can also take it back on Google's page
            }
        }
        return new Answer(200, "{}");
    }

    /* ---------- calls with the key ---------- */

    /** 200 when there is a key. 401 when the person has to sign in again. */
    private int fresh() throws IOException {
        if (key != null && System.currentTimeMillis() < until) {
            return 200;
        }
        String refresh = store.get("refresh");
        if (refresh == null) {
            return 401;
        }
        Answer r = call("POST", AUTH + "token", FORM, null, "client_id=" + enc(id) + "&client_secret=" + enc(secret) + "&refresh_token=" + enc(refresh) + "&grant_type=refresh_token");
        if (r.code == 200 && text(r.body, "access_token").length() > 0) {
            key = text(r.body, "access_token");
            until = System.currentTimeMillis() + (number(r.body, "expires_in", 3600) - 60) * 1000L;
            return 200;
        }
        if (text(r.body, "error").equals("invalid_grant")) {
            store.put("refresh", null);
            return 401;
        }
        return r.code == 0 || r.code == 200 ? 503 : r.code == 401 ? 503 : r.code;
    }

    private Answer api(String method, String url, String body) throws IOException {
        if (!Links.isGoogle(url)) {
            return new Answer(400, "{}");
        }
        for (int i = 0; ; i++) {
            int f = fresh();
            if (f != 200) {
                return new Answer(f, "{}");
            }
            Answer r = call(method, url, JSON, key, body);
            if (r.code == 401 && i == 0) {
                key = null;
                continue;
            }
            /* "too many calls" can come as 403, which else means that the file is closed to this app */
            return r.code == 403 && Pattern.compile("rate.?limit|quota", Pattern.CASE_INSENSITIVE).matcher(r.body).find() ? new Answer(429, r.body) : r;
        }
    }

    /* ---------- the little JSON this needs ---------- */

    static String text(String json, String name) {
        Matcher m = Pattern.compile("\"" + name + "\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"").matcher(json);
        if (!m.find()) {
            return "";
        }
        String s = m.group(1);
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c != '\\' || i + 1 >= s.length()) {
                out.append(c);
                continue;
            }
            char d = s.charAt(++i);
            if (d == 'u' && i + 4 < s.length() && s.substring(i + 1, i + 5).matches("[0-9a-fA-F]{4}")) {
                out.append((char) Integer.parseInt(s.substring(i + 1, i + 5), 16));
                i += 4;
            } else {
                out.append(d == 'n' ? '\n' : d == 't' ? '\t' : d == 'r' ? '\r' : d);
            }
        }
        return out.toString();
    }

    static long number(String json, String name, long other) {
        Matcher m = Pattern.compile("\"" + name + "\"\\s*:\\s*(\\d{1,12})").matcher(json);
        return m.find() ? Long.parseLong(m.group(1)) : other;
    }

    static String quote(String s) {
        StringBuilder out = new StringBuilder("\"");
        for (char c : (s == null ? "" : s).toCharArray()) {
            if (c == '"' || c == '\\') {
                out.append('\\').append(c);
            } else if (c < 32) {
                out.append(String.format("\\u%04x", (int) c));
            } else {
                out.append(c);
            }
        }
        return out.append('"').toString();
    }

    private static String enc(String s) throws IOException {
        return URLEncoder.encode(s, "UTF-8").replace("+", "%20");
    }
}
