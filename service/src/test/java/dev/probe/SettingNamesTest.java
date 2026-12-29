package dev.probe;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Properties;
import java.util.Set;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Every Spring setting in our properties files is one this version of Spring Boot reads. It
 * ignores a name it doesn't know without a word: Boot 4 renamed {@code server.error.*}, and the
 * two lines that keep stack traces out of answers did nothing until December 2026 (nothing got
 * out: Boot's own default is the same).
 *
 * <p>The names come from the lists Spring Boot ships for editors. Probe's own ({@code probe.*})
 * aren't checked here: {@code @Value} fails at startup when one is missing.
 */
class SettingNamesTest {

    private static final Path RESOURCES = Path.of("src", "main", "resources");

    @Test
    void springReadsEverySettingWeGiveIt() throws IOException {
        Set<String> read = new HashSet<>();
        Set<String> maps = new HashSet<>();
        for (URL list : Collections.list(getClass().getClassLoader()
                .getResources("META-INF/spring-configuration-metadata.json"))) {
            try (InputStream in = list.openStream()) {
                for (JsonNode property : JsonMapper.shared().readTree(in).path("properties")) {
                    if (property.path("deprecation").path("level").asString("").equals("error")) {
                        continue; // named only to say what replaced it: no longer read
                    }
                    String name = property.path("name").asString();
                    read.add(name);
                    String type = property.path("type").asString("");
                    if (type.startsWith("java.util.Map") || type.equals("java.util.Properties")) {
                        maps.add(name + ".");
                    }
                }
            }
        }
        assertThat(read).contains("server.port", "spring.datasource.url");

        int checked = 0;
        List<String> unread = new ArrayList<>();
        try (Stream<Path> files = Files.list(RESOURCES)) {
            for (Path file : files.filter(f -> f.toString().endsWith(".properties")).toList()) {
                Properties settings = new Properties();
                try (InputStream in = Files.newInputStream(file)) {
                    settings.load(in);
                }
                for (String name : settings.stringPropertyNames()) {
                    if (name.startsWith("probe.")) {
                        continue;
                    }
                    checked++;
                    if (!read.contains(name) && maps.stream().noneMatch(name::startsWith)) {
                        unread.add(file.getFileName() + ": " + name);
                    }
                }
            }
        }
        assertThat(checked).isGreaterThan(20);
        assertThat(unread).isEmpty();
    }
}
