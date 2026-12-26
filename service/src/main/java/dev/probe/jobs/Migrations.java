package dev.probe.jobs;

import java.security.cert.CertificateException;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.flyway.autoconfigure.FlywayMigrationStrategy;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Lets the API start while its database refuses connections, and migrates the database once it is
 * back. Spring Boot migrates at startup and stops the app if that fails. When Neon refused every
 * connection from 19 December 2026 (the free plan's compute was used up), each request, health
 * checks included, then started an instance that died, which cost money and left the site with
 * no answer to show.
 *
 * <p>Only a database that can't be reached is let through. A migration that fails, a refused
 * password or an untrusted certificate still stops the startup, so a bad deploy never replaces a
 * working revision.
 *
 * <p>Profile api only: a worker without its database has nothing to do, and should stop.
 *
 * <p>{@link FlywayMigrationStrategy} is Spring Boot's hook for what to do with Flyway at startup:
 * it calls {@link #migrate} in place of {@code flyway.migrate()}.
 */
@Component
@Profile("api")
public class Migrations implements FlywayMigrationStrategy {

    private static final Logger log = LoggerFactory.getLogger(Migrations.class);

    /** After a failed try, requests are refused without another for this long, so they never queue up behind a dead database. */
    static final Duration BETWEEN_TRIES = Duration.ofSeconds(5);

    /** The database can't be used now: it can't be reached, or couldn't be migrated since it came back. */
    public static final class Unavailable extends RuntimeException {
        private static final long serialVersionUID = 1L;

        Unavailable(Throwable cause) {
            super("The database is unavailable", cause);
        }
    }

    private Flyway flyway;
    private Instant nextTry = Instant.MIN;
    private FlywayException lastFailure;
    /** Volatile so that, once migrated, requests check it without taking the lock. */
    private volatile boolean migrated;

    /** At startup: migrates, or leaves it to {@link #ensureMigrated} if the database can't be reached. */
    @Override
    public synchronized void migrate(Flyway flyway) {
        this.flyway = flyway;
        try {
            flyway.migrate();
            migrated = true;
        } catch (FlywayException e) {
            if (!unreachable(e)) {
                throw e;
            }
            failed(e);
        }
    }

    /**
     * Before a request uses the database: migrates it if startup couldn't.
     *
     * @throws Unavailable if it still can't be
     */
    public void ensureMigrated() {
        if (!migrated) {
            tryAgain();
        }
    }

    private synchronized void tryAgain() {
        if (migrated) {
            return;
        }
        if (Instant.now().isBefore(nextTry)) {
            throw new Unavailable(lastFailure);
        }
        try {
            flyway.migrate();
        } catch (FlywayException e) {
            failed(e);
            throw new Unavailable(e);
        }
        migrated = true;
        log.info("The database is back, and migrated");
    }

    private void failed(FlywayException e) {
        lastFailure = e;
        nextTry = Instant.now().plus(BETWEEN_TRIES);
        log.error("The database can't be used, so requests are answered 503 until it can: {}", e.getMessage());
    }

    /**
     * Whether the failure is the database being away, by its SQL state: class 08 (no connection),
     * 53 (out of resources, which Neon answers when a plan's quota is used up) or 57P (shutting
     * down or starting up). An untrusted certificate is class 08 too, but is a wrong setting.
     */
    private static boolean unreachable(Throwable failure) {
        boolean away = false;
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof CertificateException) {
                return false;
            }
            if (cause instanceof SQLException sql && sql.getSQLState() != null) {
                String state = sql.getSQLState();
                away |= state.startsWith("08") || state.startsWith("53") || state.startsWith("57P");
            }
        }
        return away;
    }
}
