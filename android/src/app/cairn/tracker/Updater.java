package app.cairn.tracker;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Asks GitHub for the newest DueDesk and fetches its file. The only part of the app that goes online, and it talks to GitHub's own hosts only
 * (Links.isGitHub), also after a redirect. Plain Java, so it is tested without a phone (android/test).
 */
final class Updater {
    static final int NET = 1;
    static final int NONE = 2;
    static final int BUSY = 3;
    static final int HTTP = 4;
    static final int SPACE = 12;
    static final int NOAPK = 13;
    static final int STOP = 16;
    static final int BIG = 17;

    /** What went wrong, as one of the numbers above. */
    static final class Fail extends Exception {
        private static final long serialVersionUID = 1L;
        final int why;

        Fail(int why) {
            super("update: " + why);
            this.why = why;
        }
    }

    /** One answer of the server, before its redirects are followed. */
    static class Reply {
        int code;
        String location;
        String left;
        long length = -1;
        InputStream body;

        void close() {
            try {
                if (body != null) {
                    body.close();
                }
            } catch (IOException ignored) {
                // nothing more to do
            }
        }
    }

    interface Net {
        Reply open(String url, String accept) throws IOException;
    }

    interface Progress {
        void at(long got, long all);

        boolean stopped();
    }

    /** The real connection. It sends no cookies and does not name the phone. */
    static final class Https implements Net {
        @Override
        public Reply open(String url, String accept) throws IOException {
            final HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setUseCaches(false);
            c.setRequestProperty("User-Agent", "DueDesk");
            c.setRequestProperty("Accept", accept);
            Reply r = new Reply() {
                @Override
                void close() {
                    super.close();
                    c.disconnect();
                }
            };
            r.code = c.getResponseCode();
            r.location = c.getHeaderField("Location");
            r.left = c.getHeaderField("X-RateLimit-Remaining");
            try {
                String n = c.getHeaderField("Content-Length");
                r.length = n == null ? -1 : Long.parseLong(n.trim());
            } catch (NumberFormatException e) {
                r.length = -1;
            }
            if (r.code == 200) {
                r.body = c.getInputStream();
            }
            return r;
        }
    }

    private final Net net;

    Updater(Net net) {
        this.net = net;
    }

    /** Follows at most five redirects, each only to GitHub, and returns the answer with code 200. */
    private Reply get(String url, String accept) throws Fail {
        String at = url;
        for (int hop = 0; hop < 6; hop++) {
            if (!Links.isGitHub(at)) {
                throw new Fail(HTTP);
            }
            Reply r;
            try {
                r = net.open(at, accept);
            } catch (IOException e) {
                throw new Fail(NET);
            }
            if (r.code == 200 && r.body != null) {
                return r;
            }
            r.close();
            if (r.code >= 301 && r.code <= 308 && r.location != null) {
                at = r.location;
                continue;
            }
            if (r.code == 404) {
                throw new Fail(NONE);
            }
            if (r.code == 429 || (r.code == 403 && "0".equals(r.left))) {
                throw new Fail(BUSY);
            }
            throw new Fail(HTTP);
        }
        throw new Fail(HTTP);
    }

    /** The newest release, as GitHub writes it (JSON). */
    String latest(String repo) throws Fail {
        if (!Links.isRepo(repo)) {
            throw new Fail(HTTP);
        }
        Reply r = get("https://api.github.com/repos/" + repo + "/releases/latest", "application/vnd.github+json");
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int n;
            while ((n = r.body.read(chunk)) > 0) {
                out.write(chunk, 0, n);
                if (out.size() > 1024 * 1024) {
                    throw new Fail(HTTP);
                }
            }
            return out.toString("UTF-8");
        } catch (IOException e) {
            throw new Fail(NET);
        } finally {
            r.close();
        }
    }

    /** Fetches one file whole, or leaves nothing behind. */
    void file(String url, File to, long cap, Progress p) throws Fail {
        Reply r = get(url, "application/octet-stream");
        boolean ok = false;
        try {
            if (r.length > cap) {
                throw new Fail(BIG);
            }
            if (r.length > 0 && to.getParentFile().getUsableSpace() < r.length + 20L * 1024 * 1024) {
                throw new Fail(SPACE);
            }
            long got = 0;
            OutputStream out = open(to);
            try {
                byte[] chunk = new byte[32768];
                int n;
                while (true) {
                    if (p.stopped()) {
                        throw new Fail(STOP);
                    }
                    try {
                        n = r.body.read(chunk);
                    } catch (IOException e) {
                        throw new Fail(p.stopped() ? STOP : NET);
                    }
                    if (n <= 0) {
                        break;
                    }
                    got += n;
                    if (got > cap) {
                        throw new Fail(BIG);
                    }
                    write(out, chunk, n);
                    p.at(got, r.length);
                }
            } finally {
                shut(out);
            }
            if (r.length >= 0 && got != r.length) {
                throw new Fail(NET);
            }
            ok = true;
        } finally {
            r.close();
            if (!ok) {
                to.delete();
            }
        }
    }

    /** Takes the app out of the release zip. The names in the zip are only looked at, never used as a path. */
    static void apkFrom(File zip, File to, long cap) throws Fail {
        boolean ok = false;
        ZipInputStream in = null;
        try {
            in = new ZipInputStream(new FileInputStream(zip));
            ZipEntry e;
            while ((e = in.getNextEntry()) != null) {
                String name = e.getName();
                if (e.isDirectory() || !name.toLowerCase(java.util.Locale.ROOT).endsWith(".apk") || name.split("/").length > 2) {
                    continue;
                }
                long got = 0;
                OutputStream out = open(to);
                try {
                    byte[] chunk = new byte[32768];
                    int n;
                    while ((n = in.read(chunk)) > 0) {
                        got += n;
                        if (got > cap) {
                            throw new Fail(BIG);
                        }
                        write(out, chunk, n);
                    }
                } finally {
                    shut(out);
                }
                ok = got > 0;
                break;
            }
            if (!ok) {
                throw new Fail(NOAPK);
            }
        } catch (IOException e) {
            ok = false;
            throw new Fail(NOAPK);
        } finally {
            if (in != null) {
                try {
                    in.close();
                } catch (IOException ignored) {
                    // nothing more to do
                }
            }
            if (!ok) {
                to.delete();
            }
        }
    }

    private static OutputStream open(File to) throws Fail {
        try {
            return new FileOutputStream(to);
        } catch (IOException e) {
            throw new Fail(SPACE);
        }
    }

    private static void write(OutputStream out, byte[] chunk, int n) throws Fail {
        try {
            out.write(chunk, 0, n);
        } catch (IOException e) {
            throw new Fail(SPACE);
        }
    }

    private static void shut(OutputStream out) throws Fail {
        try {
            out.close();
        } catch (IOException e) {
            throw new Fail(SPACE);
        }
    }
}
