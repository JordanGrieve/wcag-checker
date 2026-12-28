package dev.probe;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Base64;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * A WebSocket server that accepts every connection and throws away what it is sent, counting
 * both. Raw sockets, because the JDK has a WebSocket client but no server, and {@link PageServer}'s
 * HTTP server can't switch a connection over to one.
 */
final class SocketServer implements AutoCloseable {

    /** Fixed by the WebSocket standard (RFC 6455): the server proves it read the key by hashing it with this. */
    private static final String ACCEPT_SUFFIX = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private static final String KEY_HEADER = "sec-websocket-key:";

    private final ServerSocket server;
    private final AtomicInteger opened = new AtomicInteger();
    private final AtomicLong received = new AtomicLong();

    SocketServer() {
        try {
            server = new ServerSocket(0, 50, InetAddress.getLoopbackAddress());
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        Thread.ofVirtual().start(() -> {
            while (!server.isClosed()) {
                try {
                    Socket socket = server.accept();
                    Thread.ofVirtual().start(() -> serve(socket));
                } catch (IOException e) {
                    // Closed by the test: the loop ends.
                }
            }
        });
    }

    private void serve(Socket socket) {
        try (socket; InputStream in = new BufferedInputStream(socket.getInputStream())) {
            String key = null;
            for (String line = line(in); !line.isEmpty(); line = line(in)) {
                if (line.toLowerCase(java.util.Locale.ROOT).startsWith(KEY_HEADER)) {
                    key = line.substring(KEY_HEADER.length()).strip();
                }
            }
            byte[] hash = MessageDigest.getInstance("SHA-1").digest((key + ACCEPT_SUFFIX).getBytes(StandardCharsets.US_ASCII));
            socket.getOutputStream().write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                    + "Sec-WebSocket-Accept: " + Base64.getEncoder().encodeToString(hash) + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            opened.incrementAndGet();
            byte[] buffer = new byte[8192];
            for (int n = in.read(buffer); n >= 0; n = in.read(buffer)) {
                received.addAndGet(n);
            }
        } catch (IOException | NoSuchAlgorithmException e) {
            // The browser went away, or the test ended.
        }
    }

    /** The next line of the request's head, without its line end. Empty at the end of the head. */
    private static String line(InputStream in) throws IOException {
        StringBuilder line = new StringBuilder();
        for (int c = in.read(); c >= 0 && c != '\n'; c = in.read()) {
            if (c != '\r') {
                line.append((char) c);
            }
        }
        return line.toString();
    }

    /** {@code ws://127.0.0.1:<port>/}. */
    String url() {
        return "ws://127.0.0.1:" + server.getLocalPort() + "/";
    }

    /** How many WebSockets have been opened. */
    int opened() {
        return opened.get();
    }

    /** How many bytes they have sent, framing included. */
    long received() {
        return received.get();
    }

    @Override
    public void close() {
        try {
            server.close();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
