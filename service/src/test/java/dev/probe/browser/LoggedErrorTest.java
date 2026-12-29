package dev.probe.browser;

import static org.assertj.core.api.Assertions.assertThat;

import com.microsoft.playwright.PlaywrightException;
import java.io.IOException;
import java.sql.SQLException;
import org.junit.jupiter.api.Test;

/** What of an exception a log line may carry: never the scanned page's text, or a URL past its site. */
class LoggedErrorTest {

    @Test
    void keepsWhatTheBrowserSaidButNotAUrlsPathOrQuery() {
        PlaywrightException error = new PlaywrightException("""
                Error {
                  message='net::ERR_ABORTED at https://example.com/reset?token=probe-secret b=probe-secret
                  name='Error
                  stack='Error: net::ERR_ABORTED at https://example.com/reset?token=probe-secret
                """);

        assertThat(LoggedError.of(error)).hasMessage(
                "com.microsoft.playwright.PlaywrightException: net::ERR_ABORTED at https://example.com");
        assertThat(LoggedError.inWords(new PlaywrightException("Target crashed")))
                .isEqualTo("com.microsoft.playwright.PlaywrightException: Target crashed");
        assertThat(LoggedError.inWords(new PlaywrightException("can't open data:text/html,probe-secret")))
                .endsWith(": can't open data:");
    }

    @Test
    void keepsWhatTheDiskAndTheDatabaseSaid() {
        assertThat(LoggedError.inWords(new IOException("No space left on device")))
                .isEqualTo("java.io.IOException: No space left on device");
        assertThat(LoggedError.inWords(new SQLException("ERROR: value too long\n  Detail: probe-secret")))
                .isEqualTo("java.sql.SQLException: ERROR: value too long");
    }

    /** Any other message can quote the page: a parser's, a converter's, one of our own. */
    @Test
    void ofAnyOtherErrorSaysOnlyItsKindAndWhereItWasThrown() {
        IllegalStateException error = new IllegalStateException("can't read \"probe-secret\"",
                new IOException("the pipe closed", new NumberFormatException("For input string: \"probe-secret\"")));
        error.addSuppressed(new IllegalArgumentException("probe-secret"));

        LoggedError logged = LoggedError.of(error);

        assertThat(logged).hasMessage("java.lang.IllegalStateException").hasStackTraceContaining("LoggedErrorTest");
        assertThat(logged.getStackTrace()).isEqualTo(error.getStackTrace());
        assertThat(logged.getCause()).hasMessage("java.io.IOException: the pipe closed");
        assertThat(logged.getCause().getCause()).hasMessage("java.lang.NumberFormatException");
        assertThat(logged.getSuppressed()).singleElement()
                .satisfies(e -> assertThat(e).hasMessage("java.lang.IllegalArgumentException"));
    }

    /** Two errors that name each other as their cause must not stop the worker that logs them. */
    @Test
    void endsWhenTheCausesGoInACircle() {
        Exception first = new Exception("first");
        Exception second = new Exception("second", first);
        first.initCause(second);

        assertThat(LoggedError.of(first)).hasMessage("java.lang.Exception");
    }
}
