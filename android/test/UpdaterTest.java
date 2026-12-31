package app.cairn.tracker;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** A pretend GitHub plays the server. Run with run.sh. */
public class UpdaterTest {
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

    /** What the pretend server answers for each address, and what it was asked. */
    static class Server implements Updater.Net {
        final Map<String, Updater.Reply> answers = new HashMap<String, Updater.Reply>();
        final List<String> asked = new ArrayList<String>();

        Server on(String url, int code, String location, InputStream body, long length) {
            Updater.Reply r = new Updater.Reply();
            r.code = code;
            r.location = location;
            r.body = body;
            r.length = length;
            answers.put(url, r);
            return this;
        }

        @Override
        public Updater.Reply open(String url, String accept) throws IOException {
            asked.add(url);
            Updater.Reply r = answers.get(url);
            if (r == null) {
                throw new IOException("no such host");
            }
            return r;
        }
    }

    static class Watch implements Updater.Progress {
        long got;
        long stopAt = Long.MAX_VALUE;

        @Override
        public void at(long g, long all) {
            got = g;
        }

        @Override
        public boolean stopped() {
            return got >= stopAt;
        }
    }

    interface Job {
        void run() throws Exception;
    }

    static int why(Job j) {
        try {
            j.run();
            return 0;
        } catch (Updater.Fail e) {
            return e.why;
        } catch (Exception e) {
            return -1;
        }
    }

    static InputStream in(byte[] b) {
        return new ByteArrayInputStream(b);
    }

    static byte[] zip(Object... nameAndData) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ZipOutputStream z = new ZipOutputStream(out);
        for (int i = 0; i < nameAndData.length; i += 2) {
            z.putNextEntry(new ZipEntry((String) nameAndData[i]));
            z.write((byte[]) nameAndData[i + 1]);
            z.closeEntry();
        }
        z.close();
        return out.toByteArray();
    }

    static File save(File dir, String name, byte[] b) throws IOException {
        File f = new File(dir, name);
        FileOutputStream o = new FileOutputStream(f);
        o.write(b);
        o.close();
        return f;
    }

    public static void main(String[] args) throws Exception {
        final File dir = Files.createTempDirectory("duedesk-upd").toFile();
        final String api = "https://api.github.com/repos/a/b/releases/latest";
        final String file = "https://github.com/a/b/releases/download/v1/x.zip";
        final String cdn = "https://release-assets.githubusercontent.com/x?sig=1";

        for (String u : new String[] {"https://api.github.com/x", "https://github.com/a", "https://objects.githubusercontent.com/a?b=c", "https://GitHub.com/a"}) {
            ok("GitHub: " + u, Links.isGitHub(u));
        }
        for (String u : new String[] {null, "", "http://github.com/a", "https://github.com:8443/a", "https://github.com@evil.example/a", "https://me@github.com/a", "https://evilgithub.com/a", "https://github.com.evil.example/a", "https://x.githubusercontent.com.evil.example/a", "https://githubusercontent.com.evil/a", "file:///sdcard/a", "javascript:alert(1)"}) {
            ok("not GitHub: " + u, !Links.isGitHub(u));
        }
        ok("a page inside Claude", Links.isPage("https://claude.ai/artifact/AbCdEf123456"));
        for (String u : new String[] {null, "http://claude.ai/artifact/a", "https://claude.ai.evil.com/artifact/a", "https://claude.ai@evil.com/a", "https://claude.ai:444/a", "https://evil.com/claude.ai/", "intent://claude.ai/"}) {
            ok("not a page: " + u, !Links.isPage(u));
        }
        ok("repository names", Links.isRepo("tugumeandrew/duedesk") && !Links.isRepo("a/b/c") && !Links.isRepo("../x?y") && !Links.isRepo(null));

        final byte[] json = "{\"tag_name\":\"v3.6.0\"}".getBytes("UTF-8");
        ok("the newest release", new Updater(new Server().on(api, 200, null, in(json), json.length)).latest("a/b").equals("{\"tag_name\":\"v3.6.0\"}"));
        ok("a repository that moved", new Updater(new Server().on(api, 301, "https://api.github.com/repositories/1/releases/latest", null, 0).on("https://api.github.com/repositories/1/releases/latest", 200, null, in(json), json.length)).latest("a/b").contains("3.6.0"));
        ok("404 is no release", why(() -> new Updater(new Server().on(api, 404, null, null, 0)).latest("a/b")) == Updater.NONE);
        ok("500 is an error", why(() -> new Updater(new Server().on(api, 500, null, null, 0)).latest("a/b")) == Updater.HTTP);
        ok("429 is busy", why(() -> new Updater(new Server().on(api, 429, null, null, 0)).latest("a/b")) == Updater.BUSY);
        final Server spent = new Server().on(api, 403, null, null, 0);
        spent.answers.get(api).left = "0";
        ok("403 with nothing left is busy", why(() -> new Updater(spent).latest("a/b")) == Updater.BUSY);
        ok("403 for another reason is an error", why(() -> new Updater(new Server().on(api, 403, null, null, 0)).latest("a/b")) == Updater.HTTP);
        ok("no connection", why(() -> new Updater(new Server()).latest("a/b")) == Updater.NET);
        ok("an endless answer is cut off", why(() -> new Updater(new Server().on(api, 200, null, in(new byte[2 * 1024 * 1024]), -1)).latest("a/b")) == Updater.HTTP);
        final Server never = new Server();
        ok("a wrong name is never asked for", why(() -> new Updater(never).latest("a/b/../c")) == Updater.HTTP && never.asked.isEmpty());

        final byte[] data = new byte[300000];
        new Random(7).nextBytes(data);
        final File to = new File(dir, "x.tmp");
        Watch w = new Watch();
        new Updater(new Server().on(file, 302, cdn, null, 0).on(cdn, 200, null, in(data), data.length)).file(file, to, 1000000, w);
        ok("a file arrives whole, over a redirect", Arrays.equals(Files.readAllBytes(to.toPath()), data) && w.got == data.length);
        to.delete();
        final Server evil = new Server().on(file, 302, "https://evil.example/x.zip", null, 0).on("https://evil.example/x.zip", 200, null, in(data), data.length);
        ok("a redirect to another site is not followed", why(() -> new Updater(evil).file(file, to, 1000000, new Watch())) == Updater.HTTP && evil.asked.size() == 1 && !to.exists());
        final Server plain = new Server().on(file, 302, "http://github.com/x.zip", null, 0);
        ok("nor one without https", why(() -> new Updater(plain).file(file, to, 1000000, new Watch())) == Updater.HTTP && plain.asked.size() == 1);
        final Server loop = new Server().on(file, 302, file, null, 0);
        ok("a circle of redirects ends", why(() -> new Updater(loop).file(file, to, 1000000, new Watch())) == Updater.HTTP && loop.asked.size() == 6);
        ok("said to be too large: not fetched", why(() -> new Updater(new Server().on(file, 200, null, in(data), data.length)).file(file, to, 1000, new Watch())) == Updater.BIG && !to.exists());
        ok("too large without saying so: stopped, nothing left", why(() -> new Updater(new Server().on(file, 200, null, in(data), -1)).file(file, to, 100000, new Watch())) == Updater.BIG && !to.exists());
        ok("a short file is no file", why(() -> new Updater(new Server().on(file, 200, null, in(data), data.length + 5)).file(file, to, 1000000, new Watch())) == Updater.NET && !to.exists());
        final InputStream broken = new InputStream() {
            int n;

            @Override
            public int read() throws IOException {
                if (n++ > 50000) {
                    throw new IOException("lost");
                }
                return 1;
            }

            @Override
            public int read(byte[] b, int off, int len) throws IOException {
                if (n > 50000) {
                    throw new IOException("lost");
                }
                n += len;
                return len;
            }
        };
        ok("a lost connection leaves nothing", why(() -> new Updater(new Server().on(file, 200, null, broken, 900000)).file(file, to, 1000000, new Watch())) == Updater.NET && !to.exists());
        final Watch halt = new Watch();
        halt.stopAt = 60000;
        ok("Cancel stops it and leaves nothing", why(() -> new Updater(new Server().on(file, 200, null, in(data), data.length)).file(file, to, 1000000, halt)) == Updater.STOP && !to.exists() && halt.got < data.length);

        final File apk = new File(dir, "app.part");
        Updater.apkFrom(save(dir, "a.zip", zip("DueDesk-3.6.0/CLAUDE.md", new byte[10], "DueDesk-3.6.0/DueDesk Mail.mcpb", new byte[50], "DueDesk-3.6.0/DueDesk for Android.apk", data)), apk, 1000000);
        ok("the app comes out of the release zip", Arrays.equals(Files.readAllBytes(apk.toPath()), data));
        apk.delete();
        ok("a zip without an app", why(() -> Updater.apkFrom(save(dir, "b.zip", zip("x/readme.txt", new byte[10])), apk, 1000000)) == Updater.NOAPK && !apk.exists());
        ok("an app hidden deeper is not taken", why(() -> Updater.apkFrom(save(dir, "c.zip", zip("x/files/old/other.apk", data)), apk, 1000000)) == Updater.NOAPK && !apk.exists());
        Updater.apkFrom(save(dir, "d.zip", zip("../evil.apk", data)), apk, 1000000);
        ok("a name in the zip is never a path", apk.exists() && !new File(dir.getParentFile(), "evil.apk").exists());
        apk.delete();
        ok("an app far too large", why(() -> Updater.apkFrom(save(dir, "e.zip", zip("x/a.apk", data)), apk, 1000)) == Updater.BIG && !apk.exists());
        final byte[] cut = Arrays.copyOf(zip("x/a.apk", data), 150000);
        ok("a damaged zip leaves nothing", why(() -> Updater.apkFrom(save(dir, "f.zip", cut), apk, 1000000)) == Updater.NOAPK && !apk.exists());

        if ("1".equals(System.getenv("LIVE"))) {
            Updater live = new Updater(new Updater.Https());
            int n = why(() -> System.out.println("live: " + live.latest("tugumeandrew/duedesk").substring(0, 60)));
            System.out.println("live answer: " + n);
        }
        for (File f : dir.listFiles()) {
            f.delete();
        }
        dir.delete();
        System.out.println(pass + " passed, " + fail + " failed");
        System.exit(fail == 0 ? 0 : 1);
    }
}
