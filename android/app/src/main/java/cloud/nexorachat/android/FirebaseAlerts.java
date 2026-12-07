package cloud.nexorachat.android;

import android.app.*;
import android.content.*;
import android.media.*;
import android.net.Uri;
import android.os.Build;
import com.google.firebase.messaging.*;
import org.json.*;

public class FirebaseAlerts extends FirebaseMessagingService {
    static final int ID = 71;
    static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
    @Override public void onNewToken(String token) {
        DeviceApi.refreshToken(this, token);
    }
    @Override public void onMessageReceived(RemoteMessage msg) {
        try {
            JSONObject event = new JSONObject(msg.getData().get("event"));
            String tag = event.getString("tag");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if ("close".equals(event.getString("kind"))) { manager.cancel(tag, ID); return; }
            boolean call = "ring".equals(event.getString("kind"));
            String channelId = call ? NotificationService.CALLS : "messages";
            if (call) {
                if (event.getLong("deadline") <= System.currentTimeMillis()) return;
                DeviceApi.call(this, event, "check");
            }
            NotificationChannel channel = new NotificationChannel(channelId, call ? "Chamadas recebidas" : "Mensagens", NotificationManager.IMPORTANCE_HIGH);
            if (call) {
                channel.enableVibration(true);
                channel.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
            }
            manager.createNotificationChannel(channel);
            String path = event.getString("path");
            Intent open = DeviceApi.open(this, path + (call ? "?incoming=" + event.getString("callId") : ""));
            PendingIntent content = PendingIntent.getActivity(this, tag.hashCode(), open, FLAGS);
            Notification.Builder notice = new Notification.Builder(this, channelId)
                .setSmallIcon(R.drawable.ic_notice).setContentTitle(call ? "Chamada no Nexora" : "Nova notificação no Nexora")
                .setContentText(call ? "Chamada recebida" : "Toque para abrir.").setContentIntent(content)
                .setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE);
            if (call) {
                Intent show = new Intent(this, RingActivity.class).setData(Uri.parse("nexora-ring://incoming/" + tag))
                    .putExtra("tag", tag).putExtra("id", ID);
                Intent action = new Intent(this, AnswerActivity.class).setData(show.getData()).putExtra("event", event.toString());
                Intent decline = new Intent(this, DeclineReceiver.class).setData(show.getData()).putExtra("event", event.toString());
                PendingIntent accept = PendingIntent.getActivity(this, ID, action, FLAGS);
                PendingIntent reject = PendingIntent.getBroadcast(this, ID, decline, FLAGS);
                notice.setCategory(Notification.CATEGORY_CALL).setTimeoutAfter(Math.max(1, event.getLong("deadline") - System.currentTimeMillis()))
                    .addAction(new Notification.Action.Builder(null, "Atender", accept).build())
                    .addAction(new Notification.Action.Builder(null, "Recusar", reject).build());
                if (Build.VERSION.SDK_INT < 34 || manager.canUseFullScreenIntent())
                    notice.setFullScreenIntent(PendingIntent.getActivity(this, ID, show, FLAGS), true);
            }
            manager.notify(tag, ID, notice.build());
        } catch (Exception ignored) { android.util.Log.w("Nexora", "Não foi possível apresentar o aviso."); }
    }
}
