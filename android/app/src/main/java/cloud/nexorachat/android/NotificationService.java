package cloud.nexorachat.android;

import android.app.*;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import com.google.androidbrowserhelper.trusted.DelegationService;

/** Chrome verifies the origin and uses the trusted browser token before delegation. */
public class NotificationService extends DelegationService {
    static final String CALLS = "incoming_calls";
    @Override public boolean onNotifyNotificationWithChannel(String tag, int id, Notification original, String name) {
        CharSequence title = original.extras.getCharSequence(Notification.EXTRA_TITLE);
        if (!"Chamada no Nexora".contentEquals(title == null ? "" : title) || original.actions == null) {
            return super.onNotifyNotificationWithChannel(tag, id, original, name);
        }
        NotificationManager manager = getSystemService(NotificationManager.class);
        NotificationChannel calls = new NotificationChannel(CALLS, "Chamadas recebidas", NotificationManager.IMPORTANCE_HIGH);
        calls.enableVibration(true);
        calls.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
        manager.createNotificationChannel(calls);
        if (!manager.areNotificationsEnabled() || manager.getNotificationChannel(CALLS).getImportance() == NotificationManager.IMPORTANCE_NONE) return false;
        Intent show = new Intent(this, RingActivity.class)
                .setData(new Uri.Builder().scheme("nexora-ring").authority("incoming").appendPath(tag).appendPath(String.valueOf(id)).build())
                .putExtra("tag", tag).putExtra("id", id);
        PendingIntent display = PendingIntent.getActivity(this, id, show, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Notification.Builder.recoverBuilder(this, original)
                .setChannelId(CALLS).setCategory(Notification.CATEGORY_CALL)
                .setVisibility(Notification.VISIBILITY_PRIVATE).setTimeoutAfter(120000);
        if (Build.VERSION.SDK_INT < 34 || manager.canUseFullScreenIntent()) builder.setFullScreenIntent(display, true);
        manager.notify(tag, id, builder.build());
        return true;
    }
}
