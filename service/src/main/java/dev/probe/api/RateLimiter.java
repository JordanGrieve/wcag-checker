package dev.probe.api;

import dev.probe.jobs.RateLimits;
import java.net.URI;
import java.time.Duration;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.util.unit.DataSize;

/**
 * Decides whether another scan may start, and whether another report or screenshot may be sent. HANDOFF §9:
 * "Rate limit per IP and cap concurrent browsers." Each limit is a count in Postgres
 * ({@link RateLimits}), so they hold however many API instances are running:
 * <ul>
 *   <li><b>address</b>: each client ({@link ClientAddress}) may start {@code probe.api.rate-limit.max}
 *       scans per {@code probe.api.rate-limit.window}, and {@code probe.api.rate-limit.daily-max}
 *       per day;</li>
 *   <li><b>network</b>: each IPv4 /24 and each IPv6 /48 ({@link ClientAddress#network}) may start
 *       {@code probe.api.network-limit.max} scans per {@code probe.api.network-limit.window},
 *       so someone holding a block of addresses can't multiply their scans by it;</li>
 *   <li><b>site</b>: each site may be scanned {@code probe.api.site-limit.daily-max} times a day,
 *       by everyone together, so Probe can't be used to hammer one site and changing the path or
 *       query to dodge the cache doesn't help;</li>
 *   <li><b>daily</b>: all visitors together may start {@code probe.api.daily-limit} scans a day,
 *       a hard ceiling on what the scanner costs;</li>
 *   <li><b>monthly</b>: and {@code probe.api.monthly-limit} scans a calendar month, and none at
 *       all once the workers have spent {@code probe.api.monthly-worker-time} scanning this month
 *       (each attempt adds its time when it ends: jobs.AuditJobs);</li>
 *   <li><b>downloads</b>: the reports and screenshots sent to everyone together may add up to
 *       {@code probe.api.download-bytes.hourly-max} an hour, a ceiling on what serving them costs, and
 *       to each client to {@code probe.api.download-bytes.client-hourly-max}, so no one address can
 *       use it up. Screenshots stop earlier, at {@code probe.api.download-bytes.screenshots-hourly-max}:
 *       a report reads without its pictures.</li>
 * </ul>
 * A day runs from midnight to midnight UTC, a month from the 1st to the 1st. The controller
 * decides what is counted and in which order (AuditController.submit).
 */
@Component
@Profile("api")
class RateLimiter {

    /**
     * Which limit refused: the {@code limit} field of the 429's body. The month's limits answer
     * "daily": the viewer already explains that code (everyone's scans are used up, try later),
     * and the message and Retry-After say it is the month.
     */
    enum Limit {
        ADDRESS("address"), SITE("site"), DAILY("daily"), BUSY("busy");

        final String code;

        Limit(String code) {
            this.code = code;
        }
    }

    /** A refusal: which limit, and how long until it lets scans through again. */
    record Refusal(Limit limit, Duration retryAfter) {}

    static final Duration DAY = RateLimits.LONGEST_WINDOW;
    static final Duration HOUR = Duration.ofHours(1);

    /** What is being sent, in the words of its refusal. */
    enum Download {
        REPORT("reports"), SCREENSHOT("screenshots");

        final String words;

        Download(String words) {
            this.words = words;
        }
    }

    /** The downloads are counted in KiB, so an hour's total never nears the column's limit. */
    private static final String DOWNLOAD_KIB = "download-kib";

    private final RateLimits limits;
    private final int perWindow;
    private final Duration window;
    private final int perDay;
    private final int perNetwork;
    private final Duration networkWindow;
    private final int perSitePerDay;
    private final int everyonePerDay;
    private final int everyonePerMonth;
    private final long workerSecondsPerMonth;
    private final long downloadKibPerHour;
    private final long screenshotKibPerHour;
    private final long clientDownloadKibPerHour;

    RateLimiter(RateLimits limits,
            @Value("${probe.api.rate-limit.max}") int perWindow,
            @Value("${probe.api.rate-limit.window}") Duration window,
            @Value("${probe.api.rate-limit.daily-max}") int perDay,
            @Value("${probe.api.network-limit.max}") int perNetwork,
            @Value("${probe.api.network-limit.window}") Duration networkWindow,
            @Value("${probe.api.site-limit.daily-max}") int perSitePerDay,
            @Value("${probe.api.daily-limit}") int everyonePerDay,
            @Value("${probe.api.monthly-limit}") int everyonePerMonth,
            @Value("${probe.api.monthly-worker-time}") Duration workerTimePerMonth,
            @Value("${probe.api.download-bytes.hourly-max}") DataSize downloadsPerHour,
            @Value("${probe.api.download-bytes.screenshots-hourly-max}") DataSize screenshotsPerHour,
            @Value("${probe.api.download-bytes.client-hourly-max}") DataSize clientDownloadsPerHour) {
        if (window.compareTo(DAY) > 0 || networkWindow.compareTo(DAY) > 0) {
            throw new IllegalArgumentException("probe.api.rate-limit.window and probe.api.network-limit.window must be a day or less");
        }
        this.limits = limits;
        this.perWindow = perWindow;
        this.window = window;
        this.perDay = perDay;
        this.perNetwork = perNetwork;
        this.networkWindow = networkWindow;
        this.perSitePerDay = perSitePerDay;
        this.everyonePerDay = everyonePerDay;
        this.everyonePerMonth = everyonePerMonth;
        this.workerSecondsPerMonth = workerTimePerMonth.toSeconds();
        this.downloadKibPerHour = Math.max(1, downloadsPerHour.toKilobytes());
        this.screenshotKibPerHour = Math.max(1, screenshotsPerHour.toKilobytes());
        this.clientDownloadKibPerHour = Math.max(1, clientDownloadsPerHour.toKilobytes());
    }

    /**
     * Counts one scan from this client ({@link ClientAddress#of}), against its short window and
     * then its day. A client already over its short window isn't counted against its day too.
     */
    Optional<Refusal> forClient(String client) {
        Optional<Duration> wait = limits.take("client:" + client, perWindow, window);
        if (wait.isEmpty()) {
            wait = limits.take("client-day:" + client, perDay, DAY);
        }
        return wait.map(w -> new Refusal(Limit.ADDRESS, w));
    }

    /**
     * Counts one scan from this network ({@link ClientAddress#networkOf}). The viewer explains it
     * as the address's limit: to the visitor it is the same thing.
     */
    Optional<Refusal> forNetwork(String network) {
        return limits.take("network:" + network, perNetwork, networkWindow).map(w -> new Refusal(Limit.ADDRESS, w));
    }

    /** Counts one scan of this site (see {@link RateLimits#site}). */
    Optional<Refusal> forSite(URI url) {
        return limits.take(RateLimits.siteKey(url), perSitePerDay, DAY).map(w -> new Refusal(Limit.SITE, w));
    }

    /** Counts one scan against everyone's daily total. */
    Optional<Refusal> forEveryone() {
        return limits.take(RateLimits.EVERYONE, everyonePerDay, DAY).map(w -> new Refusal(Limit.DAILY, w));
    }

    /** Counts one scan against everyone's total for this calendar month. */
    Optional<Refusal> forTheMonth() {
        return limits.takeThisMonth(RateLimits.MONTH_SCANS, everyonePerMonth).map(w -> new Refusal(Limit.DAILY, w));
    }

    /** Whether the workers have used up this month's time. Counts nothing. */
    Optional<Refusal> workerTimeLeft() {
        return limits.reachedThisMonth(RateLimits.MONTH_WORKER_SECONDS, workerSecondsPerMonth)
                .map(w -> new Refusal(Limit.DAILY, w));
    }

    /**
     * Counts a report or screenshot of this many bytes against the client's hour ({@link ClientAddress#of})
     * and everyone's, or against neither when one of them is used up: a refused one isn't sent.
     * Both kinds are added to one total, which only the reports may take past the screenshots' limit.
     */
    Optional<Refusal> forDownload(String client, Download what, long bytes) {
        long kib = Math.max(1, (bytes + 1023) / 1024);
        String clients = DOWNLOAD_KIB + ":" + client;
        Optional<Duration> wait = limits.spend(clients, kib, clientDownloadKibPerHour, HOUR);
        if (wait.isPresent()) {
            return wait.map(w -> new Refusal(Limit.ADDRESS, w));
        }
        long most = what == Download.SCREENSHOT ? screenshotKibPerHour : downloadKibPerHour;
        wait = limits.spend(DOWNLOAD_KIB, kib, most, HOUR);
        if (wait.isPresent()) {
            limits.giveBack(clients, kib, HOUR);
        }
        return wait.map(w -> new Refusal(Limit.BUSY, w));
    }
}
