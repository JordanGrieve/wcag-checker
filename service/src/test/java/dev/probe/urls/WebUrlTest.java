package dev.probe.urls;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URI;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class WebUrlTest {

    @ParameterizedTest
    @CsvSource(delimiterString = " -> ", value = {
        "https://a.test/x|y{z}^`.png -> https://a.test/x%7Cy%7Bz%7D%5E%60.png",
        "https://a.test/a b\"<c>.png -> https://a.test/a%20b%22%3Cc%3E.png",
        "https://a.test/50%.png?off=50%&x=%2 -> https://a.test/50%25.png?off=50%25&x=%252",
        "https://a.test/i[1].png?ids[]=1 -> https://a.test/i%5B1%5D.png?ids[]=1",
        "https://a.test/#a#b|c -> https://a.test/#a%23b%7Cc",
        // A Location header's address may be relative, or name only the site.
        "/b|c?d|e -> /b%7Cc?d%7Ce",
        "b|c.css -> b%7Cc.css",
        "//cdn.test/b|c -> //cdn.test/b%7Cc"})
    void writesWhatOnlyBrowsersAllowAsEscapes(String raw, String encoded) {
        assertThat(WebUrl.encoded(raw)).isEqualTo(encoded);
        assertThat(URI.create(encoded)).hasToString(encoded);
    }

    @ParameterizedTest
    @ValueSource(strings = {"https://a.test/caf%C3%A9?q=a+b&c=%7C;d#e?f/g", "https://a.test/café", "https://a.test:8443", "mailto:a@b.test", "",
        "https://a.test/x?y?z", "https://[2606:2800::1]:443/"})
    void leavesAnAddressThatIsAlreadyFineAlone(String url) {
        assertThat(WebUrl.encoded(url)).isEqualTo(url);
    }

    /** The site decides where a request goes, so nothing odd in it is tidied away. */
    @ParameterizedTest
    @ValueSource(strings = {"https://a|b.test/", "https://a.test\\@b.test/", "https://a.test |/", "https:\\\\a.test/", "https://a.test/b\\c"})
    void leavesAnOddSiteOrABackslashForUriToRefuse(String url) {
        assertThat(WebUrl.encoded(url)).isEqualTo(url);
        assertThatThrownBy(() -> new URI(WebUrl.encoded(url))).isInstanceOf(java.net.URISyntaxException.class);
    }

    @Test
    void readsTheSiteAndTheHost() {
        assertThat(WebUrl.site("https://a_b.test:8443/a|b?c")).isEqualTo("https://a_b.test:8443");
        assertThat(WebUrl.site("https://a.test?b")).isEqualTo("https://a.test");
        assertThat(WebUrl.site("/a/b")).isEmpty();
        assertThat(WebUrl.host("https://A_b.Test:8443/a|b?c@d")).isEqualTo("a_b.test");
        assertThat(WebUrl.host("https://user:pass@a.test/")).isEqualTo("a.test");
        assertThat(WebUrl.host("https://[::1]:80/")).isEqualTo("[::1]");
        assertThat(WebUrl.host("https://[::1]/")).isEqualTo("[::1]");
        assertThat(WebUrl.host("data:text/html,//a.test/")).isEmpty();
    }
}
