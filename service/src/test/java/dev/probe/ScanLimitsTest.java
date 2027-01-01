package dev.probe;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.microsoft.playwright.PlaywrightException;
import dev.probe.browser.PageLoader;
import dev.probe.browser.RequestGate;
import dev.probe.worker.AuditWorker;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

/**
 * What a hosted scan may do besides reach an address: how long it may take, how many redirects
 * it follows, how much it downloads, and what happens to downloads, dialogs and popups.
 * Pages come from {@link PageServer}, through the worker's own gate around the test guard.
 */
@Timeout(value = 90, unit = TimeUnit.SECONDS)
class ScanLimitsTest {

    private static final Duration LIMIT = Duration.ofSeconds(60);
    private static final Duration SHORT = Duration.ofSeconds(5);

    private final RequestGate gate = AuditWorker.gate(new PageServerGuard());
    private final PageLoader loader = new PageLoader();

    /**
     * A page whose answer never finishes arriving. The deadline kills the browser (the page's
     * own navigation timeout, 30 seconds, is longer than this test's limit), and the next scan
     * in the same JVM still runs.
     */
    @Test
    void aPageThatNeverFinishesLoadingIsStoppedAtTheDeadline() {
        long start = System.nanoTime();

        assertThatThrownBy(() -> loader.withPage(page("/never"), SHORT, gate, stage -> { }, p -> p.title()))
                .isInstanceOf(PageLoader.TimeoutException.class);

        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(25));
        String title = loader.withPage(page("/pages/titled.html"), LIMIT, gate, stage -> { }, p -> p.title());
        assertThat(title).isEqualTo("Probe test page");
    }

    /** A script that loops for ever before the load event: the load never ends, the deadline does. */
    @Test
    void aPageThatLoopsForeverWhileLoadingIsStoppedAtTheDeadline() {
        long start = System.nanoTime();

        assertThatThrownBy(() -> loader.withPage(page("/pages/busy-while-loading.html"), SHORT, gate, stage -> { }, p -> p.title()))
                .isInstanceOf(PageLoader.TimeoutException.class);

        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(25));
    }

    /** The first request and ten redirects are made; the eleventh redirect is not followed. */
    @Test
    void aPageThatRedirectsForeverIsRefusedAfterTenRedirects() {
        assertThatThrownBy(() -> loader.withPage(page("/loop?n=1000"), LIMIT, gate, stage -> { }, p -> p.title()))
                .isInstanceOf(PlaywrightException.class)
                .hasMessage("the page redirected more than 10 times");
        assertThat(PageServer.loopRequests(1000)).isEqualTo(11);
    }

    @Test
    void aSubresourceThatRedirectsForeverFails() {
        Object result = loader.withPage(page("/pages/titled.html"), LIMIT, gate, stage -> { },
                p -> p.evaluate("fetch('/loop?n=2000').then(r => 'read ' + r.url, e => 'failed')"));

        assertThat(result).isEqualTo("failed");
        assertThat(PageServer.loopRequests(2000)).isEqualTo(11);
    }

    /** A page larger than the limit is not loaded; the size is judged by its Content-Length. */
    @Test
    void aPageLargerThanTheLimitIsRefused() {
        PageLoader small = new PageLoader(new PageLoader.Limits(10, 4096, 1024 * 1024));

        assertThatThrownBy(() -> small.withPage(page("/bytes?n=5000"), LIMIT, gate, stage -> { }, p -> p.title()))
                .isInstanceOf(PlaywrightException.class)
                .hasMessage("larger than 4 KB");
    }

    /** Each answer has a size limit, and so do all of a page's answers together. */
    @Test
    void subresourcesLargerThanTheLimitsAreRefused() {
        PageLoader small = new PageLoader(new PageLoader.Limits(10, 4096, 12 * 1024));
        String read = "url => fetch(url).then(r => r.text()).then(t => 'read ' + t.length, e => 'failed')";

        String results = small.withPage(page("/pages/titled.html"), LIMIT, gate, stage -> { }, p -> p.evaluate(read, "/bytes?n=5000")
                + " " + p.evaluate(read, "/bytes?n=3000") + " " + p.evaluate(read, "/bytes?n=3000")
                + " " + p.evaluate(read, "/bytes?n=3000") + " " + p.evaluate(read, "/bytes?n=3000"));

        // 5000 is over the 4 KB limit; the 3000s fit until they add up to more than 12 KB with the page.
        assertThat(results).isEqualTo("failed read 3033 read 3033 read 3033 failed");
    }

    /**
     * An answer that doesn't say its size (sent in chunks, with no Content-Length) is measured
     * once it has arrived, and held to the same limits: it never reaches the page if it is too big.
     */
    @Test
    void anAnswerWithoutALengthIsMeasuredToo() {
        PageLoader small = new PageLoader(new PageLoader.Limits(10, 4096, 1024 * 1024));
        String read = "url => fetch(url).then(r => r.text()).then(t => 'read ' + t.length, e => 'failed')";

        String results = small.withPage(page("/pages/titled.html"), LIMIT, gate, stage -> { },
                p -> p.evaluate(read, "/chunked?n=5000") + " " + p.evaluate(read, "/chunked?n=1000"));

        assertThat(results).isEqualTo("failed read 1033");
    }

    /**
     * What a page sends counts towards the same limits as what it loads, or a scanned page could
     * use the worker to send another site gigabytes, in a handful of requests. The 5000 is over
     * the limit for one request; the 3000s are sent until they and the page add up to 12 KB.
     */
    @Test
    void whatAPageSendsIsLimitedToo() {
        PageLoader small = new PageLoader(new PageLoader.Limits(10, 4096, 12 * 1024));
        String send = "n => fetch('/hit?tag=sent-' + n, { method: 'POST', body: 'x'.repeat(n) }).then(r => r.text(), e => 'failed')";

        String results = small.withPage(page("/pages/titled.html"), LIMIT, gate, stage -> { }, p -> p.evaluate(send, 5000)
                + " " + p.evaluate(send, 3000) + " " + p.evaluate(send, 3000) + " " + p.evaluate(send, 3000)
                + " " + p.evaluate(send, 3000));

        assertThat(results).isEqualTo("failed hit hit hit failed");
        assertThat(PageServer.hits("sent-5000")).as("never sent").isZero();
        assertThat(PageServer.hits("sent-3000")).isEqualTo(3);
    }

    /** A long address is sent too: 400 requests with megabytes in the query would be a flood. */
    @Test
    void aLongAddressCountsAsSent() {
        PageLoader small = new PageLoader(new PageLoader.Limits(10, 4096, 1024 * 1024));

        Object result = small.withPage(page("/pages/titled.html"), LIMIT, gate, stage -> { },
                p -> p.evaluate("fetch('/hit?tag=long&x=' + 'x'.repeat(5000)).then(r => r.text(), e => 'failed')"));

        assertThat(result).isEqualTo("failed");
        assertThat(PageServer.hits("long")).isZero();
    }

    /**
     * Opens n WebSockets to {@code url} inside a dedicated worker, one after another, sending
     * {@code size} characters on each, and says how many opened.
     */
    private static final String WORKER_SOCKETS = """
            ({ url, n, size }) => new Promise((resolve) => {
              const source = `(async () => {
                let opened = 0;
                for (let i = 0; i < ${n}; i++) {
                  await new Promise((next) => {
                    const ws = new WebSocket('${url}' + i);
                    ws.onopen = () => { opened++; ws.send('x'.repeat(${size})); next(); };
                    ws.onerror = next;
                  });
                }
                setTimeout(() => postMessage(opened), 500);
              })()`;
              const worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
              worker.onmessage = (event) => resolve(event.data);
            })""";

    /** Chromium's own check of private addresses is off here: it would stop the sockets by itself. */
    private static PageLoader withSockets(PageLoader.Limits limits) {
        return new PageLoader(limits, List.of(BrowserRequestsTest.NO_LOCAL_NETWORK_CHECKS));
    }

    /**
     * A WebSocket opened inside a worker can't be stopped one by one (Playwright only says it
     * opened), so a scan whose workers open more than one host may be sent is stopped.
     */
    @Test
    void aScanWhoseWorkersOpenTooManyWebSocketsIsStopped() {
        PageLoader capped = withSockets(new PageLoader.Limits(10, 25L * 1024 * 1024, 100L * 1024 * 1024, 1000, 10));

        try (SocketServer server = new SocketServer()) {
            assertThatThrownBy(() -> capped.withPage(page("/pages/titled.html"), LIMIT, gate, stage -> { },
                    p -> p.evaluate(WORKER_SOCKETS, Map.of("url", server.url(), "n", 1000, "size", 1))))
                    .isInstanceOf(PageLoader.StoppedException.class)
                    .hasMessage("The page's workers opened more than 10 WebSockets, so the scan was stopped.");

            assertThat(server.opened()).isBetween(10, 100);
        }
    }

    /** A few are fine: the scan goes on, and so do the page's own, which the filter already counts. */
    @Test
    void aWorkerMayOpenAFewWebSockets() {
        PageLoader capped = withSockets(new PageLoader.Limits(10, 25L * 1024 * 1024, 100L * 1024 * 1024, 1000, 10));
        String ownSockets = "() => Promise.all(Array.from({ length: 6 }, (_, i) => new Promise(resolve => {"
                + " const ws = new WebSocket('ws://' + location.host + '/hit?tag=own-sockets&i=' + i);"
                + " ws.onopen = ws.onerror = ws.onclose = () => resolve(i); }))).then(all => all.length)";

        try (SocketServer server = new SocketServer()) {
            String opened = capped.withPage(page("/pages/titled.html"), LIMIT, gate, stage -> { },
                    p -> p.evaluate(ownSockets) + " " + p.evaluate(WORKER_SOCKETS, Map.of("url", server.url(), "n", 6, "size", 1)));

            assertThat(opened).isEqualTo("6 6");
            assertThat(server.opened()).isEqualTo(6);
            assertThat(PageServer.hits("own-sockets")).isEqualTo(6);
        }
    }

    /** What goes through WebSockets is measured too, up to the limit for all a page's answers. */
    @Test
    void aScanWhoseWebSocketsMoveTooMuchIsStopped() {
        PageLoader small = withSockets(new PageLoader.Limits(10, 4096, 12 * 1024));

        try (SocketServer server = new SocketServer()) {
            assertThatThrownBy(() -> small.withPage(page("/pages/titled.html"), LIMIT, gate, stage -> { },
                    p -> p.evaluate(WORKER_SOCKETS, Map.of("url", server.url(), "n", 90, "size", 3000))))
                    .isInstanceOf(PageLoader.StoppedException.class)
                    .hasMessage("The page sent and received more than 12 KB through WebSockets, so the scan was stopped.");

            assertThat(server.received()).isBetween(12_000L, 200_000L);
        }
    }

    /** Fires n fetches of /hit with this tag at once and says how many were answered. */
    private static final String FETCH_MANY = "async ({ tag, n }) => (await Promise.allSettled(Array.from({ length: n },"
            + " (_, i) => fetch('/hit?tag=' + tag + '&i=' + i).then(r => r.text())))).filter(r => r.status === 'fulfilled').length";

    /**
     * A scan makes at most so many requests in all (20 here, with the page itself): the rest are
     * stopped before they leave, so a page can't use the worker to flood other sites, and the
     * scan still finishes.
     */
    @Test
    void aScanMakesAtMostTheRequestsAllowedInAll() {
        PageLoader capped = new PageLoader(new PageLoader.Limits(10, 25L * 1024 * 1024, 100L * 1024 * 1024, 20, 1000));

        Object answered = capped.withPage(page("/pages/titled.html"), LIMIT, gate, stage -> { },
                p -> p.evaluate(FETCH_MANY, Map.of("tag", "in-all", "n", 50)));

        assertThat(PageServer.hits("in-all")).isEqualTo(answered).isBetween(1, 19);
    }

    /** And at most so many to any one host (20 here). */
    @Test
    void aScanMakesAtMostTheRequestsAllowedToOneHost() {
        PageLoader capped = new PageLoader(new PageLoader.Limits(10, 25L * 1024 * 1024, 100L * 1024 * 1024, 1000, 20));

        Object answered = capped.withPage(page("/pages/titled.html"), LIMIT, gate, stage -> { },
                p -> p.evaluate(FETCH_MANY, Map.of("tag", "one-host", "n", 50)));

        assertThat(PageServer.hits("one-host")).isEqualTo(answered).isBetween(1, 19);
    }

    /** A URL that answers with a file to save is not a page; nothing is downloaded. */
    @Test
    void aDownloadIsNotAPage() {
        assertThatThrownBy(() -> loader.withPage(page("/download"), LIMIT, gate, stage -> { }, p -> p.title()))
                .isInstanceOf(PlaywrightException.class)
                .hasMessageContaining("Download is starting");
    }

    /** alert, confirm and prompt are dismissed at once, so the page loads and the scan goes on. */
    @Test
    void dialogsAreDismissed() {
        Object answers = loader.withPage(page("/pages/dialogs.html"), SHORT, gate, stage -> { },
                p -> p.evaluate("JSON.stringify(window.answers)"));

        assertThat(answers).isEqualTo("[false,null]");
    }

    /** A popup is closed as soon as it opens; the scan stays on the page it was asked to scan. */
    @Test
    void popupsAreClosed() {
        int pages = loader.withPage(page("/pages/titled.html"), LIMIT, gate, stage -> { }, p -> {
            p.evaluate("window.open('/pages/reveal.html')");
            p.waitForTimeout(1000);
            return p.context().pages().size();
        });

        assertThat(pages).isEqualTo(1);
    }

    private static URI page(String path) {
        return URI.create(PageServer.url(path));
    }
}
