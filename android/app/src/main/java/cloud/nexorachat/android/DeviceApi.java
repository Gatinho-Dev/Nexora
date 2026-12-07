package cloud.nexorachat.android;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.Intent;
import android.net.Uri;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

final class DeviceApi {
    static final String ORIGIN = "https://nexorachat.cloud";
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("delivery", Context.MODE_PRIVATE); }

    static JSONObject post(String method, JSONObject input) throws Exception {
        HttpURLConnection connection = (HttpURLConnection)new URL(ORIGIN + "/api/trpc/android." + method).openConnection();
        try {
            connection.setConnectTimeout(4500);
            connection.setReadTimeout(5000);
            connection.setInstanceFollowRedirects(false);
            connection.setRequestMethod("POST");
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json");
            try (OutputStream out = connection.getOutputStream()) {
                out.write(new JSONObject().put("json", input).toString().getBytes(StandardCharsets.UTF_8));
            }
            if (connection.getResponseCode() != 200) throw new IOException("Pedido não aceito.");
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(connection.getInputStream(), StandardCharsets.UTF_8))) {
                StringBuilder body = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) body.append(line);
                return new JSONObject(body.toString()).getJSONObject("result").getJSONObject("data").getJSONObject("json");
            }
        } finally { connection.disconnect(); }
    }

    static synchronized void refreshToken(Context context, String currentToken) {
        SharedPreferences prefs = prefs(context);
        if (currentToken != null) prefs.edit().putString("pendingToken", currentToken).apply();
        String token = prefs.getString("pendingToken", null);
        String secret = prefs.getString("secret", null);
        if (token == null || secret == null) return;
        try {
            post("refresh", new JSONObject().put("secret", secret).put("token", token));
            prefs.edit().remove("pendingToken").apply();
        } catch (Exception ignored) { /* Retry when the application next opens. */ }
    }

    static JSONObject call(Context c, JSONObject event, String action) throws Exception {
        return post("callAction", new JSONObject().put("secret", prefs(c).getString("secret", ""))
            .put("conversationId", event.getInt("conversationId")).put("callId", event.getString("callId")).put("action", action));
    }

    static Intent open(Context c, String path) {
        Uri url = Uri.parse(ORIGIN + (path.startsWith("/channels/") ? path : "/channels/@me"));
        return new Intent(c, NexoraLauncher.class).setAction(Intent.ACTION_VIEW).setData(url);
    }
}
