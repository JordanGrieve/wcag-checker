package dev.probe.api;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.CorsFilter;

/**
 * CORS: which web pages may call the API from a browser. Only the viewer's own origins
 * (property probe.api.allowed-origins); a browser on any other site gets no
 * Access-Control-Allow-Origin header, so it cannot read the answer, and its preflight is
 * refused with 403.
 *
 * <p>CORS only binds browsers. It is not access control: curl ignores it. Abuse is limited by
 * the rate limit and the concurrency cap (S2).
 *
 * <p>A filter that runs before every other, not Spring MVC's own CORS setting, which only covers
 * answers the controller gives: {@link RequestLimit} and {@link RequestShield} refuse a request
 * before that, and a browser hid those refusals from the viewer (December 2026). It answers
 * preflights itself, so they aren't counted in {@link RequestLimit}; answering one costs no more
 * than refusing it would.
 */
@Configuration
@Profile("api")
class CorsConfig {

    /** Spring splits a comma-separated property into the list. */
    @Bean
    FilterRegistrationBean<CorsFilter> corsFilter(@Value("${probe.api.allowed-origins}") List<String> allowedOrigins) {
        CorsConfiguration viewerOnly = new CorsConfiguration();
        viewerOnly.setAllowedOrigins(allowedOrigins);
        viewerOnly.setAllowedMethods(List.of("GET", "POST"));
        viewerOnly.setAllowedHeaders(List.of(HttpHeaders.CONTENT_TYPE));
        viewerOnly.setExposedHeaders(List.of(HttpHeaders.RETRY_AFTER));
        viewerOnly.setAllowCredentials(false);
        viewerOnly.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource paths = new UrlBasedCorsConfigurationSource();
        paths.registerCorsConfiguration("/v1/**", viewerOnly);
        FilterRegistrationBean<CorsFilter> first = new FilterRegistrationBean<>(new CorsFilter(paths));
        first.setOrder(Ordered.HIGHEST_PRECEDENCE);
        return first;
    }
}
