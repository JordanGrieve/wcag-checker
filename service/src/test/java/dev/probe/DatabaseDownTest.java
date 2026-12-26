package dev.probe;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.context.ConfigurableApplicationContext;

/**
 * The API while its database refuses connections, as Neon did from 19 December 2026 with the free
 * plan's compute used up. The API then failed to start at all: each health check started an
 * instance that died, which cost money, and visitors were told nothing useful. Now it starts,
 * answers 503 "unavailable", and migrates the database when it is back.
 *
 * <p>Each test has a database of its own, with no tables yet, behind a {@link SwitchedDatabase}.
 */
class DatabaseDownTest {

    private static final String VIEWER = "https://viewer.test";
    private static final String UNKNOWN = "/v1/audits/00000000-0000-4000-8000-000000000404";

    private final HttpClient http = HttpClient.newHttpClient();
    private final String database = "down_" + UUID.randomUUID().toString().replace("-", "");
    private SwitchedDatabase postgres;
    private ConfigurableApplicationContext api;

    @BeforeEach
    void anEmptyDatabase() throws Exception {
        onTheServer("CREATE DATABASE " + database);
        URI server = URI.create(ScannerTestSupport.jdbcUrl().substring("jdbc:".length()));
        postgres = new SwitchedDatabase(server.getHost(), server.getPort());
    }

    @AfterEach
    void stop() throws Exception {
        if (api != null) {
            api.close();
        }
        postgres.close();
        http.close();
        onTheServer("DROP DATABASE " + database + " WITH (FORCE)");
    }

    @Test
    void startsWithoutItsDatabaseAndSaysScanningIsUnavailable() throws Exception {
        postgres.refuse();
        api = start(ScannerTestSupport.password());

        assertThat(get("/readyz").statusCode()).isEqualTo(200);
        HttpResponse<String> submitted = submit();
        assertUnavailable(submitted);
        // Without this header a browser hides the answer from the site, which then can't say why.
        assertThat(submitted.headers().firstValue("Access-Control-Allow-Origin")).contains(VIEWER);
        assertUnavailable(get(UNKNOWN));
        assertUnavailable(get("/v1/checks/00000000-0000-4000-8000-000000000404"));
    }

    /** The browser asks this first; refused, it never sends the scan and the site sees no answer at all. */
    @Test
    void stillAnswersTheBrowsersPreflight() throws Exception {
        postgres.refuse();
        api = start(ScannerTestSupport.password());

        HttpResponse<String> preflight = send(request("/v1/audits")
                .header("Access-Control-Request-Method", "POST")
                .header("Access-Control-Request-Headers", "content-type")
                .method("OPTIONS", HttpRequest.BodyPublishers.noBody()));
        assertThat(preflight.statusCode()).isEqualTo(200);
    }

    @Test
    void migratesTheDatabaseOnceItIsBack() throws Exception {
        postgres.refuse();
        api = start(ScannerTestSupport.password());
        assertUnavailable(get(UNKNOWN));

        postgres.accept();

        // Not found, rather than an error: the table is there to look in.
        assertThat(untilAvailable().statusCode()).isEqualTo(404);
    }

    @Test
    void saysTheSameWhenTheDatabaseGoesAwayWhileItRuns() throws Exception {
        api = start(ScannerTestSupport.password());
        assertThat(get(UNKNOWN).statusCode()).isEqualTo(404);

        postgres.refuse();
        assertUnavailable(get(UNKNOWN));
        assertUnavailable(submit());

        postgres.accept();
        assertThat(untilAvailable().statusCode()).isEqualTo(404);
    }

    /** A wrong setting must fail the deploy, so Cloud Run keeps the revision that works. */
    @Test
    void aWrongPasswordStillStopsItStarting() {
        assertThatThrownBy(() -> api = start("not-the-password"))
                .hasStackTraceContaining("password authentication failed");
    }

    private ConfigurableApplicationContext start(String password) {
        return SpringApplication.run(ProbeApplication.class,
                "--spring.profiles.active=api", "--server.port=0",
                "--spring.datasource.url=jdbc:postgresql://localhost:" + postgres.port() + "/" + database,
                "--spring.datasource.username=" + ScannerTestSupport.username(),
                "--spring.datasource.password=" + password,
                // How long a request waits for a connection: 20 seconds in production.
                "--spring.datasource.hikari.connection-timeout=1000",
                "--probe.api.allowed-origins=" + VIEWER);
    }

    private static void assertUnavailable(HttpResponse<String> response) {
        assertThat(response.statusCode()).as(response.body()).isEqualTo(503);
        assertThat(response.body()).isEqualTo("{\"error\":\"unavailable\","
                + "\"message\":\"WCAG Checker can't scan pages or show results right now. Try again later.\"}");
    }

    /** The first answer that isn't 503, or the last one after 20 seconds: the API doesn't try the database on every request. */
    private HttpResponse<String> untilAvailable() throws Exception {
        Instant deadline = Instant.now().plusSeconds(20);
        HttpResponse<String> response = get(UNKNOWN);
        while (response.statusCode() == 503 && Instant.now().isBefore(deadline)) {
            Thread.sleep(Duration.ofMillis(250));
            response = get(UNKNOWN);
        }
        return response;
    }

    private HttpResponse<String> get(String path) throws Exception {
        return send(request(path));
    }

    private HttpResponse<String> submit() throws Exception {
        return send(request("/v1/audits").header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"url\": \"https://example.com/\"}")));
    }

    private HttpRequest.Builder request(String path) {
        int port = ((WebServerApplicationContext) api).getWebServer().getPort();
        return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).header("Origin", VIEWER);
    }

    private HttpResponse<String> send(HttpRequest.Builder request) throws Exception {
        return http.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static void onTheServer(String sql) throws SQLException {
        try (Connection connection = DriverManager.getConnection(ScannerTestSupport.jdbcUrl(),
                ScannerTestSupport.username(), ScannerTestSupport.password());
                Statement statement = connection.createStatement()) {
            statement.execute(sql);
        }
    }
}
