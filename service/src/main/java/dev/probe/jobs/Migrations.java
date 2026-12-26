package dev.probe.jobs;

import java.io.IOException;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.concurrent.locks.ReentrantLock;
import javax.net.ssl.SSLException;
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

    private final Duration betweenTries;
    /** Held by the one thread trying the database; the fields below change only under it. */
    private final ReentrantLock trying = new ReentrantLock();
    private Flyway flyway;
    private Instant nextTry = Instant.MIN;
    /** Volatile, as is {@code migrated}, because requests read them without the lock. */
    private volatile Exception lastFailure;
    private volatile boolean migrated;

    public Migrations() {
        this(BETWEEN_TRIES);
    }

    /** For tests, which try again sooner. */
    Migrations(Duration betweenTries) {
        this.betweenTries = betweenTries;
    }

    /** At startup: migrates, or leaves it to {@link #ensureMigrated} if the database can't be reached. */
    @Override
    public void migrate(Flyway flyway) {
        trying.lock();
        try {
            this.flyway = flyway;
            Optional<SQLException> away = away();
            if (away.isPresent()) {
                failed(away.get());
                return;
            }
            flyway.migrate();
            migrated = true;
        } finally {
            trying.unlock();
        }
    }

    /**
     * Before a request uses the database: migrates it if startup couldn't.
     *
     * @throws Unavailable if it still can't be, or if another request is finding out
     */
    public void ensureMigrated() {
        if (migrated) {
            return;
        }
        // Not lock(): a try can take many seconds, and every request would wait behind it.
        if (!trying.tryLock()) {
            throw new Unavailable(lastFailure);
        }
        try {
            tryAgain();
        } finally {
            trying.unlock();
        }
    }

    private void tryAgain() {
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

    private void failed(Exception e) {
        lastFailure = e;
        nextTry = Instant.now().plus(betweenTries);
        log.error("The database can't be used, so requests are answered 503 until it can: {}", e.getMessage());
    }

    /**
     * Why the database can't be reached, or empty if it can, or if what is wrong is a setting.
     * Asked with a connection of its own, before migrating: a migration that fails can carry the
     * same SQL states (53100, a full disk), and must stop the startup.
     */
    private Optional<SQLException> away() {
        try (Connection _ = flyway.getConfiguration().getDataSource().getConnection()) {
            return Optional.empty();
        } catch (SQLException e) {
            // Any other failure is left for Flyway to meet, and report, itself.
            return unreachable(e) ? Optional.of(e) : Optional.empty();
        }
    }

    /**
     * Whether a refused connection is the database being away: the network's failure (an
     * IOException underneath), or the server's own SQL state, class 53 (out of resources, which
     * Neon answers when a plan's quota is used up) or 57P (shutting down or starting up). A
     * certificate that isn't trusted, or is for another host, is a wrong setting: the first has a
     * TLS failure underneath, the second nothing at all, though both carry a lost connection's state.
     */
    private static boolean unreachable(SQLException failure) {
        boolean away = false;
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof SSLException) {
                return false;
            }
            away |= cause instanceof IOException;
            if (cause instanceof SQLException sql && sql.getSQLState() != null) {
                away |= sql.getSQLState().startsWith("53") || sql.getSQLState().startsWith("57P");
            }
        }
        return away;
    }
}
