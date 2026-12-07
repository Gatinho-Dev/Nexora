package cloud.nexorachat.android;

import android.os.Bundle;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

public final class NexoraLauncher extends LauncherActivity {
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        new Thread(() -> DeviceApi.refreshToken(this, null)).start();
    }
}
