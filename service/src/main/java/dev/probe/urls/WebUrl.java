package dev.probe.urls;

import java.util.HexFormat;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reads the addresses browsers use, which {@link java.net.URI} is stricter about: a browser sends
 * {@code |}, <code>{</code> or a lone {@code %} in a path or query as they are, and URI refuses the
 * whole address. Pages use such addresses for fonts, images and scripts, and a scan that refused
 * them measured the page without those files (December 2026).
 *
 * <p>Only what comes after the site (scheme, host and port) is ever changed or skipped. The site
 * is what decides where a request goes, so an odd character there is left for {@code UrlGuard} to
 * refuse.
 */
public final class WebUrl {

    /** The scheme and the site, each only if the address has it. A path, query or fragment ends the site. */
    private static final Pattern SITE = Pattern.compile("(?:[A-Za-z][A-Za-z0-9+.-]*:)?(?://([^/?#]*))?");
    private static final Pattern PORT = Pattern.compile(":[0-9]*$");
    /**
     * What browsers allow after the site and URI doesn't. Not the backslash, which a browser reads
     * as a slash: an address with one is still refused.
     */
    private static final String BROWSERS_ONLY = " \"<>^`{|}";

    private WebUrl() {
    }

    /** The address with the characters only browsers allow written as %XX, which servers read as the same. */
    public static String encoded(String url) {
        int start = site(url).length();
        StringBuilder encoded = new StringBuilder(url.length() + 16).append(url, 0, start);
        // Which part this character is in: '/' the path, '?' the query, '#' the fragment.
        char part = '/';
        for (int i = start; i < url.length(); i++) {
            char c = url.charAt(i);
            if ((c == '?' && part == '/') || (c == '#' && part != '#')) {
                part = c;
                encoded.append(c);
            } else if (BROWSERS_ONLY.indexOf(c) >= 0 || c == '#' || (part == '/' && (c == '[' || c == ']'))
                    || (c == '%' && !isEscape(url, i))) {
                encoded.append('%').append(HexFormat.of().withUpperCase().toHexDigits((byte) c));
            } else {
                encoded.append(c);
            }
        }
        return encoded.toString();
    }

    /** Whether the % at {@code i} starts an escape such as %7C. */
    private static boolean isEscape(String url, int i) {
        return i + 2 < url.length() && HexFormat.isHexDigit(url.charAt(i + 1)) && HexFormat.isHexDigit(url.charAt(i + 2));
    }

    /** "https://example.com:8443" from "https://example.com:8443/a?b": the address up to its path, as written. */
    public static String site(String url) {
        Matcher site = SITE.matcher(url);
        return site.lookingAt() ? site.group() : "";
    }

    /** The host in lower case, without a user name or port; empty for an address with none. */
    public static String host(String url) {
        Matcher site = SITE.matcher(url);
        if (!site.lookingAt() || site.group(1) == null) {
            return "";
        }
        String authority = site.group(1);
        return PORT.matcher(authority.substring(authority.lastIndexOf('@') + 1)).replaceFirst("").toLowerCase(Locale.ROOT);
    }
}
