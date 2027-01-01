package app.cairn.tracker;

import java.net.URI;

/** Which addresses this app may open or fetch. Plain Java, so it is tested without a phone. */
final class Links {
    private Links() {
    }

    /** A page inside Claude: https, exactly claude.ai, no user name and no port. */
    static boolean isPage(String url) {
        return host(url).equals("claude.ai");
    }

    /** GitHub's own hosts: the only ones Updater talks to. Release files come from a host ending in .githubusercontent.com. */
    static boolean isGitHub(String url) {
        String h = host(url);
        return h.equals("api.github.com") || h.equals("github.com") || h.endsWith(".githubusercontent.com");
    }

    /** The three hosts Google.java talks to. */
    static boolean isGoogle(String url) {
        String h = host(url);
        return h.equals("oauth2.googleapis.com") || h.equals("sheets.googleapis.com") || h.equals("www.googleapis.com");
    }

    static boolean isRepo(String repo) {
        return repo != null && repo.matches("[A-Za-z0-9_.-]{1,60}/[A-Za-z0-9_.-]{1,100}");
    }

    /** The host of a clean https address, or "" for anything else. */
    private static String host(String url) {
        try {
            URI u = new URI(url);
            if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost() == null || u.getRawUserInfo() != null || u.getPort() != -1) {
                return "";
            }
            return u.getHost().toLowerCase(java.util.Locale.ROOT);
        } catch (Exception e) {
            return "";
        }
    }
}
