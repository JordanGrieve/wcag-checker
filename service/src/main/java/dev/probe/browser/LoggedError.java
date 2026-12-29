package dev.probe.browser;

import com.microsoft.playwright.PlaywrightException;
import java.io.IOException;
import java.sql.SQLException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * An exception as a log line may carry it: its kind, where it was thrown, and its causes, with
 * none of the scanned page's text and no URL's path or query. An error met while a page is being
 * scanned can quote either in its message (the JSON it couldn't read, the address it couldn't
 * reach), and logs are kept longer and read more widely than the audit (ENGINEERING.md §8).
 *
 * <p>So a message is kept only for the kinds that speak of the machinery: the browser's, the
 * disk's and the database's (whose server is told not to quote what it was sent:
 * logServerErrorDetail in application.properties). Of any other, the kind and the line it was
 * thrown from say enough to find it.
 *
 * <p>Beside {@link LoggedUrl} for the same reason: whoever scans may import {@code browser}.
 */
public final class LoggedError extends Exception {

    private static final long serialVersionUID = 1L;

    /** How many causes deep to go: more than any real error, and an end for one that goes in a circle. */
    private static final int DEEPEST = 10;
    private static final Pattern URL = Pattern.compile("[A-Za-z][A-Za-z0-9+.-]*://\\S+|(?:data|blob):\\S+");

    private LoggedError(Throwable error, LoggedError cause) {
        super(inWords(error), cause);
        setStackTrace(error.getStackTrace());
    }

    /** The error to give the logger in place of {@code error}. */
    public static LoggedError of(Throwable error) {
        return of(error, DEEPEST);
    }

    private static LoggedError of(Throwable error, int deep) {
        LoggedError cause = error.getCause() == null || deep == 0 ? null : of(error.getCause(), deep - 1);
        LoggedError logged = new LoggedError(error, cause);
        if (deep > 0) {
            for (Throwable suppressed : error.getSuppressed()) {
                logged.addSuppressed(of(suppressed, deep - 1));
            }
        }
        return logged;
    }

    /** The error in one line: its kind, and what may be kept of its message. */
    public static String inWords(Throwable error) {
        String kind = error.getClass().getName();
        boolean aboutTheMachinery = error instanceof PlaywrightException || error instanceof SQLException
                || error instanceof IOException;
        return aboutTheMachinery ? kind + ": " + withoutUrls(PageLoader.cause(error.getMessage())) : kind;
    }

    /**
     * The first URL as its site alone, and nothing after it: a URL with a space in it goes on
     * past where it seems to end.
     */
    private static String withoutUrls(String line) {
        Matcher url = URL.matcher(line);
        return url.find() ? line.substring(0, url.start()) + LoggedUrl.of(url.group()) : line;
    }
}
