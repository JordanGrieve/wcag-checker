package dev.probe.browser;

import java.util.Optional;

/**
 * Decides, for each request the browser is about to make while it scans, whether it may.
 * {@link PageLoader} asks it about the page itself, every redirect, every subresource, frame,
 * fetch and WebSocket, and then about the address each fetch actually connected to. The hosted
 * worker answers with its URL guard. It lives here, not in {@code guard}, because
 * {@code browser} never imports {@code guard}.
 *
 * <p>Both methods are abstract on purpose: a gate that forgot the connection check would
 * silently drop the DNS-rebinding defence, so every gate has to say what it does.
 */
public interface RequestGate {

    /** Empty if the browser may ask for this URL, otherwise why not. */
    Optional<Refusal> refuse(String url);

    /**
     * Checked after a request was answered: empty if the answer may reach the page, given the
     * address the connection really went to.
     */
    Optional<Refusal> refuseConnection(String ipAddress, int port);

    /** @param message a sentence for the person who asked for the scan */
    record Refusal(Why why, String message) {

        /** Whether the address is one a scan must never reach. */
        public boolean blockedAddress() {
            return why == Why.BLOCKED_ADDRESS;
        }
    }

    /** Why a request was refused. */
    enum Why {
        /** An address a scan must never reach: private, loopback, metadata and so on. */
        BLOCKED_ADDRESS,
        /** The name does not exist, so a visitor's browser would not have loaded it either. */
        NO_SUCH_SITE,
        /** Anything else Probe does not load: another port or scheme, a user name in the address. */
        NOT_ALLOWED
    }
}
