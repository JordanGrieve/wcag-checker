package dev.probe;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Stands between the app and the tests' Postgres, and can be switched off: {@link #refuse} cuts
 * every open connection and answers each new one the way Neon does once a plan's compute is used
 * up (SQL state 53000), and {@link #accept} passes connections on again.
 */
final class SwitchedDatabase implements AutoCloseable {

    private final String host;
    private final int targetPort;
    private final ServerSocket server;
    private final Set<Socket> open = ConcurrentHashMap.newKeySet();
    private volatile boolean refusing;

    SwitchedDatabase(String host, int targetPort) throws IOException {
        this.host = host;
        this.targetPort = targetPort;
        this.server = new ServerSocket(0, 50, InetAddress.getLoopbackAddress());
        Thread.ofVirtual().start(this::listen);
    }

    int port() {
        return server.getLocalPort();
    }

    void refuse() {
        refusing = true;
        open.forEach(SwitchedDatabase::closeQuietly);
        open.clear();
    }

    void accept() {
        refusing = false;
    }

    @Override
    public void close() throws IOException {
        server.close();
        refuse();
    }

    private void listen() {
        while (!server.isClosed()) {
            try {
                Socket client = server.accept();
                Thread.ofVirtual().start(() -> handle(client));
            } catch (IOException _) {
                // Closed at the end of the test; the loop's condition ends it.
            }
        }
    }

    private void handle(Socket client) {
        try (client) {
            if (refusing) {
                refuseLikeNeon(client);
                return;
            }
            try (Socket postgres = new Socket(host, targetPort)) {
                open.add(client);
                open.add(postgres);
                // refuse() may have run since the check above, before these two were there to cut.
                if (refusing) {
                    return;
                }
                Thread back = Thread.ofVirtual().start(() -> copy(postgres, client));
                copy(client, postgres);
                back.join();
            } finally {
                open.remove(client);
            }
        } catch (IOException | InterruptedException _) {
            // A connection cut by refuse() or by the app: nothing more to pass on.
        }
    }

    /** One direction, until either end closes; then both are closed, so the other direction ends too. */
    private void copy(Socket from, Socket to) {
        try {
            from.getInputStream().transferTo(to.getOutputStream());
        } catch (IOException _) {
            // Cut by refuse() or by the app.
        } finally {
            closeQuietly(from);
            closeQuietly(to);
            open.remove(from);
        }
    }

    /** Postgres's protocol: "no" to a request for TLS, then an ErrorResponse to the startup message. */
    private static void refuseLikeNeon(Socket client) throws IOException {
        DataInputStream in = new DataInputStream(client.getInputStream());
        DataOutputStream out = new DataOutputStream(client.getOutputStream());
        int sslRequest = 80877103;
        int length = in.readInt();
        int code = in.readInt();
        if (code == sslRequest) {
            out.writeByte('N');
            out.flush();
            length = in.readInt();
            in.readInt();
        }
        in.skipNBytes(length - 8L);
        ByteArrayOutputStream fields = new ByteArrayOutputStream();
        for (String field : new String[] {"SFATAL", "VFATAL", "C53000",
            "MYour account or project has exceeded the quota. Upgrade your plan to increase limits."}) {
            fields.writeBytes(field.getBytes(StandardCharsets.UTF_8));
            fields.write(0);
        }
        fields.write(0);
        out.writeByte('E');
        out.writeInt(fields.size() + 4);
        fields.writeTo(out);
        out.flush();
    }

    private static void closeQuietly(Socket socket) {
        try {
            socket.close();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
