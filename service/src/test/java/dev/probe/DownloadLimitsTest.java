package dev.probe;

import static org.assertj.core.api.Assertions.assertThat;

import dev.probe.jobs.AuditJobs;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Properties;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.util.unit.DataSize;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Serving reports and screenshots, over real HTTP: how long a browser may keep a screenshot, and the
 * hourly budgets on the bytes sent, so downloading the same things again and again can't run up the
 * bill or trip the wire that closes the API (deploy/gcp/monitoring/tripwire-api-bytes.json). Here
 * everyone together gets 20 KB, of which 10 KB for screenshots, and one address 7 KB. Each
 * request comes from another address unless the test says otherwise. Profile api only; the audits
 * are stored straight into the queue's table.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
    "probe.api.trusted-proxy-hops=1", "probe.api.download-bytes.hourly-max=20KB",
    "probe.api.download-bytes.screenshots-hourly-max=10KB", "probe.api.download-bytes.client-hourly-max=7KB",
    "probe.retention=30d"})
@ActiveProfiles("api")
class DownloadLimitsTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        ScannerTestSupport.database(registry);
    }

    @LocalServerPort
    int port;

    @Autowired
    JdbcClient db;

    @Autowired
    AuditJobs jobs;

    private final HttpClient http = HttpClient.newHttpClient();
    private int clients;

    @BeforeEach
    void startClean() {
        db.sql("DELETE FROM audits").update();
        db.sql("DELETE FROM rate_limits").update();
    }

    /** An audit's screenshots never change, so a browser may keep them as long as the audit is kept (30 days). */
    @Test
    void aBrowserMayKeepAScreenshotAsLongAsTheAuditIsKept() throws Exception {
        UUID id = finishedAudit(new byte[1000], new byte[500]);

        for (String path : new String[] {"/screenshot", "/screenshot-320"}) {
            HttpResponse<byte[]> answer = get("/v1/audits/" + id + path);
            assertThat(answer.statusCode()).isEqualTo(200);
            assertThat(answer.headers().firstValue("Cache-Control")).as(path).hasValue("private, max-age=2592000, immutable");
        }
    }

    /**
     * 4 KB images against a 10 KB hour: the third is still sent (8 KB had gone before it), then
     * the budget is used up and both kinds of screenshot are refused with a 429 until the hour ends.
     */
    @Test
    void screenshotsServedInAnHourStopAtTheBudget() throws Exception {
        UUID id = finishedAudit(new byte[4096], new byte[1024]);
        for (int i = 0; i < 3; i++) {
            assertThat(get("/v1/audits/" + id + "/screenshot").statusCode()).isEqualTo(200);
        }

        HttpResponse<byte[]> refused = get("/v1/audits/" + id + "/screenshot");

        assertThat(refused.statusCode()).isEqualTo(429);
        JsonNode body = JSON.readTree(refused.body());
        assertThat(body.get("error").asString()).isEqualTo("rate-limited");
        assertThat(body.get("limit").asString()).isEqualTo("busy");
        assertThat(body.get("message").asString())
                .startsWith("WCAG Checker has sent as many screenshots as it can this hour. Try again in ");
        assertThat(Long.parseLong(refused.headers().firstValue("Retry-After").orElseThrow())).isBetween(1L, 3600L);
        assertThat(get("/v1/audits/" + id + "/screenshot-320").statusCode()).isEqualTo(429);
        assertThat(get("/v1/audits/" + UUID.randomUUID() + "/screenshot").statusCode()).as("still not found").isEqualTo(404);
    }

    /**
     * Reports count too: until December 2026 they didn't, and one address asking for the same one
     * over and over could send enough to trip the wire that closes the API to everyone. They go on
     * after the screenshots have stopped, as a report reads without its pictures and not the other
     * way round, and stop at the whole budget.
     */
    @Test
    void reportsCountTowardsTheBudgetAndOutlastTheScreenshots() throws Exception {
        UUID id = finishedAudit(new byte[4096], new byte[1024], report(4096));
        for (int i = 0; i < 3; i++) {
            assertThat(get("/v1/audits/" + id + "/screenshot").statusCode()).isEqualTo(200);
        }
        assertThat(get("/v1/audits/" + id + "/screenshot").statusCode()).as("screenshots are used up").isEqualTo(429);
        // 12 KB sent. Two more reports of 4 KB and a little fit under 20 KB, and one goes over it.
        for (int i = 0; i < 2; i++) {
            HttpResponse<byte[]> sent = get("/v1/audits/" + id);
            assertThat(sent.statusCode()).as("report %d", i).isEqualTo(200);
            assertThat(JSON.readTree(sent.body()).at("/report/filler").asString()).hasSize(4096);
        }

        HttpResponse<byte[]> refused = get("/v1/audits/" + id);

        assertThat(refused.statusCode()).isEqualTo(429);
        JsonNode body = JSON.readTree(refused.body());
        assertThat(body.get("limit").asString()).isEqualTo("busy");
        assertThat(body.get("message").asString())
                .startsWith("WCAG Checker has sent as many reports as it can this hour. Try again in ");
        assertThat(refused.headers().firstValue("Retry-After")).isPresent();
        UUID waiting = jobs.insert("https://example.com/other");
        assertThat(get("/v1/audits/" + waiting).statusCode()).as("a scan with no report yet can still be watched").isEqualTo(200);
    }

    /** One address can use up only its own share: the others go on being served. */
    @Test
    void oneAddressCannotUseUpEveryonesBudget() throws Exception {
        UUID id = finishedAudit(new byte[4096], new byte[1024], report(100));
        for (int i = 0; i < 2; i++) {
            assertThat(get("/v1/audits/" + id + "/screenshot", "203.0.113.9").statusCode()).isEqualTo(200);
        }

        for (String path : new String[] {"/screenshot", "/screenshot-320", ""}) {
            HttpResponse<byte[]> refused = get("/v1/audits/" + id + path, "203.0.113.9");
            assertThat(refused.statusCode()).as(path).isEqualTo(429);
            JsonNode body = JSON.readTree(refused.body());
            assertThat(body.get("limit").asString()).isEqualTo("address");
            assertThat(body.get("message").asString())
                    .startsWith("Your address has been sent as much as WCAG Checker sends one address in an hour. Try again in ");
        }
        assertThat(get("/v1/audits/" + id + "/screenshot", "203.0.113.10").statusCode()).as("another address").isEqualTo(200);
    }

    /**
     * What everyone's budget refused was never sent, so it doesn't count against the address that
     * asked: someone whose report's pictures were refused, however often, can still open the report.
     */
    @Test
    void whatWasRefusedForEveryoneIsNotTakenFromTheAddress() throws Exception {
        UUID id = finishedAudit(new byte[4096], new byte[1024], report(100));
        for (int i = 0; i < 3; i++) {
            assertThat(get("/v1/audits/" + id + "/screenshot").statusCode()).isEqualTo(200);
        }

        for (int i = 0; i < 3; i++) {
            HttpResponse<byte[]> refused = get("/v1/audits/" + id + "/screenshot", "203.0.113.9");
            assertThat(refused.statusCode()).isEqualTo(429);
            assertThat(JSON.readTree(refused.body()).get("limit").asString()).as("refusal %d", i).isEqualTo("busy");
        }

        assertThat(get("/v1/audits/" + id, "203.0.113.9").statusCode()).as("the report").isEqualTo(200);
    }

    /** A page asks for its pictures all at once: each refusal undoes only what it had counted itself. */
    @Test
    void whatWasRefusedForEveryoneIsNotTakenFromTheAddressHoweverManyAskAtOnce() throws Exception {
        UUID id = finishedAudit(new byte[4096], new byte[1024], report(100));
        for (int i = 0; i < 3; i++) {
            assertThat(get("/v1/audits/" + id + "/screenshot").statusCode()).isEqualTo(200);
        }

        // An address no other test uses: they'd share its requests a minute (api.RequestLimit).
        HttpRequest request = request("/v1/audits/" + id + "/screenshot", "203.0.113.11");
        List<CompletableFuture<HttpResponse<byte[]>>> asked = Stream
                .generate(() -> http.sendAsync(request, HttpResponse.BodyHandlers.ofByteArray()))
                .limit(16)
                .toList();

        // Every answer first: one still on its way would be counted in the next test.
        List<byte[]> answers = asked.stream().map(answer -> answer.join().body()).toList();
        assertThat(answers).allSatisfy(body ->
                assertThat(JSON.readTree(body).get("limit").asString()).isEqualTo("busy"));
        assertThat(db.sql("SELECT coalesce(sum(count), 0) FROM rate_limits WHERE client LIKE '%203.0.113.11'")
                .query(Long.class).single()).as("counted against the address").isZero();
    }

    /**
     * The limits that ship leave room under the tripwire. The API counts clock hours; the tripwire
     * adds up any hour, so one that straddles two of ours can hold two budgets. The rest is for
     * everything the API sends that isn't counted: polls, refusals, headers, its own queries.
     */
    @Test
    void theBudgetThatShipsCannotTripTheWireThatClosesTheApi() throws Exception {
        Properties shipped = new Properties();
        try (InputStream file = Files.newInputStream(Path.of("src/main/resources/application.properties"))) {
            shipped.load(file);
        }
        JsonNode wire = JSON.readTree(Files.readString(Path.of("../deploy/gcp/monitoring/tripwire-api-bytes.json")));
        long closesAt = wire.at("/conditions/0/conditionThreshold/thresholdValue").asLong();
        long everyone = DataSize.parse(shipped.getProperty("probe.api.download-bytes.hourly-max")).toBytes();
        long screenshots = DataSize.parse(shipped.getProperty("probe.api.download-bytes.screenshots-hourly-max")).toBytes();
        long oneAddress = DataSize.parse(shipped.getProperty("probe.api.download-bytes.client-hourly-max")).toBytes();

        assertThat(closesAt).isPositive();
        assertThat(2 * everyone).isLessThan(closesAt * 4 / 5);
        assertThat(screenshots).isLessThan(everyone);
        assertThat(oneAddress).isLessThan(everyone / 2);
    }

    /** Stores a done audit with these screenshots, as a worker would. */
    private UUID finishedAudit(byte[] jpeg, byte[] reflowJpeg) {
        return finishedAudit(jpeg, reflowJpeg, "{}");
    }

    private UUID finishedAudit(byte[] jpeg, byte[] reflowJpeg, String report) {
        UUID id = jobs.insert("https://example.com/");
        AuditJobs.Claim claim = jobs.claim().orElseThrow();
        assertThat(claim.id()).isEqualTo(id);
        assertThat(jobs.finish(claim, report, jpeg, reflowJpeg)).isTrue();
        return id;
    }

    /** A report with this many characters in it, as far as the API can tell. */
    private static String report(int characters) {
        return "{\"filler\": \"" + "x".repeat(characters) + "\"}";
    }

    /** From an address of its own. */
    private HttpResponse<byte[]> get(String path) throws Exception {
        return get(path, "198.51.100." + (clients++ % 250));
    }

    private HttpResponse<byte[]> get(String path, String address) throws Exception {
        return http.send(request(path, address), HttpResponse.BodyHandlers.ofByteArray());
    }

    private HttpRequest request(String path, String address) {
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .timeout(Duration.ofSeconds(30))
                .header("X-Forwarded-For", address)
                .build();
    }
}
