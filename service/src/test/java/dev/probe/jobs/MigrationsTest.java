package dev.probe.jobs;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import dev.probe.ScannerTestSupport;
import java.net.ConnectException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.datasource.AbstractDataSource;

/** What counts as the database being away, and what requests do while it is. DatabaseDownTest runs the whole API. */
class MigrationsTest {

    /** Class 53 is also what Neon refuses connections with; here the database is there, and the migration is what failed. */
    @Test
    void aMigrationThatRunsOutOfDiskStillStopsTheStartup(@TempDir Path migrations) throws Exception {
        Files.writeString(migrations.resolve("V1__fails.sql"),
                "DO $$ BEGIN RAISE EXCEPTION 'no space left on device' USING ERRCODE = '53100'; END $$;");
        String schema = "fails_" + UUID.randomUUID().toString().replace("-", "");
        Flyway flyway = Flyway.configure()
                .dataSource(ScannerTestSupport.jdbcUrl(), ScannerTestSupport.username(), ScannerTestSupport.password())
                .schemas(schema)
                .cleanDisabled(false)
                .locations("filesystem:" + migrations)
                .load();
        try {
            assertThatThrownBy(() -> new Migrations().migrate(flyway)).hasStackTraceContaining("no space left on device");
        } finally {
            flyway.clean();
        }
    }

    /** One request tries the database; the others are answered at once rather than waiting behind a slow try. */
    @Test
    void requestsDoNotQueueUpBehindASlowTry() throws Exception {
        CountDownLatch trying = new CountDownLatch(1);
        CountDownLatch finish = new CountDownLatch(1);
        AtomicInteger tries = new AtomicInteger();
        Flyway flyway = Flyway.configure().dataSource(new AbstractDataSource() {
            @Override
            public Connection getConnection() throws SQLException {
                if (tries.incrementAndGet() > 1) {
                    trying.countDown();
                    await(finish);
                }
                throw new SQLException("Connection refused", "08001", new ConnectException("Connection refused"));
            }

            @Override
            public Connection getConnection(String username, String password) throws SQLException {
                return getConnection();
            }
        }).connectRetries(0).load();
        Migrations migrations = new Migrations(Duration.ZERO);
        migrations.migrate(flyway);

        Thread slow = Thread.ofVirtual().start(() ->
                assertThatThrownBy(migrations::ensureMigrated).isInstanceOf(Migrations.Unavailable.class));
        try {
            await(trying);
            assertTimeoutPreemptively(Duration.ofSeconds(5), () ->
                    assertThatThrownBy(migrations::ensureMigrated).isInstanceOf(Migrations.Unavailable.class));
        } finally {
            finish.countDown();
            slow.join();
        }
    }

    private static void await(CountDownLatch latch) {
        try {
            if (!latch.await(20, TimeUnit.SECONDS)) {
                throw new IllegalStateException("nothing happened in 20 seconds");
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }
}
