package dev.probe.api;

import dev.probe.jobs.Migrations;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.web.cors.CorsUtils;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Before each request that needs the database, makes sure it has been migrated: the API may have
 * started while the database was away ({@link Migrations}). If it still is, the request is answered
 * 503 "unavailable" (ApiErrors). The health checks aren't under /v1, so they never ask.
 *
 * <p>An interceptor rather than a filter: it runs after Spring has added the CORS headers, without
 * which a browser would hide the answer from the site.
 */
@Configuration
@Profile("api")
class DatabaseCheck implements WebMvcConfigurer {

    private final Migrations migrations;

    DatabaseCheck(Migrations migrations) {
        this.migrations = migrations;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                // A browser's preflight needs no database, and refusing it would stop the browser
                // sending the request whose answer says what is wrong.
                if (!CorsUtils.isPreFlightRequest(request)) {
                    migrations.ensureMigrated();
                }
                return true;
            }
        }).addPathPatterns("/v1/**");
    }
}
