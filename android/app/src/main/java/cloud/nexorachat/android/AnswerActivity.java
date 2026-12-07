package cloud.nexorachat.android;

import android.app.*;
import android.os.Bundle;
import android.widget.Toast;
import org.json.JSONObject;

public class AnswerActivity extends Activity {
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        new Thread(() -> {
            try {
                JSONObject event = new JSONObject(getIntent().getStringExtra("event"));
                getSystemService(NotificationManager.class).cancel(event.getString("tag"), FirebaseAlerts.ID);
                String answer = DeviceApi.call(this, event, "answer").getString("answer");
                String path = event.getString("path") + "?incoming=" + event.getString("callId") + "#nativeAnswer=" + answer;
                runOnUiThread(() -> { startActivity(DeviceApi.open(this, path)); finish(); });
            } catch (Exception error) {
                runOnUiThread(() -> { Toast.makeText(this, "Não foi possível atender esta chamada.", Toast.LENGTH_LONG).show(); finish(); });
            }
        }).start();
    }
}
