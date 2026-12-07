package cloud.nexorachat.android;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.widget.Toast;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.UUID;
import org.json.JSONObject;

public class BindActivity extends Activity {
    private String ticket;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        Uri uri = getIntent().getData();
        if (uri == null || !"bind".equals(uri.getHost()) || uri.getLastPathSegment() == null ||
                !uri.getLastPathSegment().matches("[a-f0-9]{64}")) { finish(); return; }
        ticket = uri.getLastPathSegment();
        new AlertDialog.Builder(this).setTitle("Vincular chamadas ao Nexora?")
            .setMessage("Continue se você acabou de escolher Vincular este aparelho nas configurações da sua conta.")
            .setPositiveButton("Vincular", (d,w) -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{ Manifest.permission.POST_NOTIFICATIONS }, 1);
                else bind();
            }).setNegativeButton("Cancelar", (d,w) -> finish()).setOnCancelListener(d -> finish()).show();
    }
    @Override public void onRequestPermissionsResult(int request, String[] perms, int[] result) {
        super.onRequestPermissionsResult(request, perms, result);
        if (request == 1 && result.length > 0 && result[0] == PackageManager.PERMISSION_GRANTED) bind();
        else done("Ative as notificações do Nexora nos ajustes do Android.");
    }
    private void bind() {
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            if (!task.isSuccessful()) { done("Não foi possível registrar este aparelho no Firebase."); return; }
            new Thread(() -> {
                try {
                    String secret = (UUID.randomUUID().toString() + UUID.randomUUID()).replace("-", "");
                    DeviceApi.post("bind", new JSONObject().put("ticket", ticket).put("token", task.getResult()).put("secret", secret));
                    DeviceApi.prefs(this).edit().putString("secret", secret).remove("pendingToken").apply();
                    runOnUiThread(() -> {
                        if (Build.VERSION.SDK_INT >= 34 && !getSystemService(NotificationManager.class).canUseFullScreenIntent()) {
                            new AlertDialog.Builder(this).setTitle("Chamadas na tela bloqueada")
                                .setMessage("Permita os alertas em tela cheia para ver Atender e Recusar quando o telefone estiver bloqueado.")
                                .setPositiveButton("Abrir ajustes", (d,w) -> {
                                    startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getPackageName())));
                                    finish();
                                }).setNegativeButton("Agora não", (d,w) -> finish()).setOnCancelListener(d -> finish()).show();
                        } else done("Aparelho vinculado.");
                    });
                } catch (Exception error) { done("Falha ao vincular. Gere um novo vínculo nas configurações do Nexora."); }
            }).start();
        });
    }
    private void done(String message) { runOnUiThread(() -> { Toast.makeText(this, message, Toast.LENGTH_LONG).show(); finish(); }); }
}
