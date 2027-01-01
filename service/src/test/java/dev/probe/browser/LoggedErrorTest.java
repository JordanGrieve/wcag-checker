package dev.probe.browser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import com.microsoft.playwright.PlaywrightException;
import java.io.IOException;
import java.net.ProtocolException;
import java.sql.SQLException;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/** What of an exception a log line may carry: never the scanned page's text, or a URL past its site. */
class LoggedErrorTest {

    private static final String PLAYWRIGHT = "com.microsoft.playwright.PlaywrightException";

    /** What the browser and its driver say of themselves, as they word it, and nothing after it. */
    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            net::ERR_ABORTED at https://example.com/reset?token=probe-secret | net::ERR_ABORTED
            net::ERR_SSL_CLIENT_AUTH_SIGNATURE_FAILED                        | net::ERR_SSL_CLIENT_AUTH_SIGNATURE_FAILED
            Timeout 30000ms exceeded.                                        | Timeout 30000ms exceeded
            Target crashed                                                   | Target crashed
            Target page, context or browser has been closed                  | Target page, context or browser has been closed
            Page crashed                                                     | Page crashed
            Protocol error (Page.captureScreenshot): probe-secret            | Protocol error (Page.captureScreenshot)
            TypeError: Cannot read properties of null (reading 'x')          | TypeError
            """)
    void keepsWhatTheBrowserSaid(String message, String kept) {
        String wrapped = """
                Error {
                  message='%s
                  name='Error
                  stack='Error: %s
                """.formatted(message, message);

        assertThat(LoggedError.of(new PlaywrightException(wrapped))).hasMessage(PLAYWRIGHT + ": " + kept);
        assertThat(LoggedError.inWords(new PlaywrightException(message))).isEqualTo(PLAYWRIGHT + ": " + kept);
    }

    /** An error a page's script threw reaches Probe as the browser's, in the page's own words. */
    @ParameterizedTest
    @ValueSource(strings = {"probe-secret", "ProbeSecret: probe-secret", "Uncaught \"probe-secret\"",
            "probe-secret net::ERR_ABORTED", "can't open data:text/html,probe-secret"})
    void ofAnErrorThePageThrewSaysOnlyItsKind(String message) {
        assertThat(LoggedError.inWords(new PlaywrightException(message))).isEqualTo(PLAYWRIGHT);
    }

    /** A page can word its error like one of the browser's: no browser's code is long enough to say much in. */
    @ParameterizedTest
    @ValueSource(strings = {"net::ERR_", "Protocol error (Page.", "Protocol error ("})
    void ofAnErrorThePageMadeLookLikeTheBrowsersSaysOnlyItsKind(String start) {
        String message = start + "PROBESECRET".repeat(10) + (start.contains(".") ? ")" : ".x)");
        assertThat(LoggedError.inWords(new PlaywrightException(message))).isEqualTo(PLAYWRIGHT);
    }

    /** The page chooses how long its error is, and the worker that logs it has no deadline any more. */
    @Test
    void isQuickHoweverLongTheMessage() {
        String endless = "a".repeat(1_000_000);
        assertTimeoutPreemptively(Duration.ofSeconds(5), () -> {
            assertThat(LoggedError.inWords(new PlaywrightException(endless))).isEqualTo(PLAYWRIGHT);
            assertThat(LoggedError.inWords(new IOException(endless))).hasSizeLessThan(400);
        });
    }

    @Test
    void keepsWhatTheDiskAndTheDatabaseSaid() {
        assertThat(LoggedError.inWords(new IOException("can't open https://example.com/reset?token=probe-secret now")))
                .isEqualTo("java.io.IOException: can't open https://example.com");
        // The JDK's HTTP client quotes the line another server sent.
        assertThat(LoggedError.inWords(new ProtocolException("Invalid status line: \"probe-secret\"")))
                .isEqualTo("java.net.ProtocolException");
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
