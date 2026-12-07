package cloud.nexorachat.android;

import android.app.NotificationManager;
import android.content.*;
import org.json.JSONObject;

public class DeclineReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                JSONObject event = new JSONObject(intent.getStringExtra("event"));
                context.getSystemService(NotificationManager.class).cancel(event.getString("tag"), FirebaseAlerts.ID);
                DeviceApi.call(context, event, "decline");
            } catch (Exception ignored) { android.util.Log.w("Nexora", "A recusa não foi entregue."); }
            finally { pending.finish(); }
        }).start();
    }
}
