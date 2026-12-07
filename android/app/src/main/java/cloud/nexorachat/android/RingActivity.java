package cloud.nexorachat.android;

import android.app.*;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.*;
import android.service.notification.StatusBarNotification;
import android.view.*;
import android.widget.*;

/** Only the two call controls may be displayed above the keyguard. */
public class RingActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable check = new Runnable() {
        public void run() {
            if (incoming() == null) finish();
            else handler.postDelayed(this, 700);
        }
    };
    private Notification incoming() {
        String tag = getIntent().getStringExtra("tag");
        int id = getIntent().getIntExtra("id", -1);
        for (StatusBarNotification item : getSystemService(NotificationManager.class).getActiveNotifications()) {
            if (item.getId() == id && tag != null && tag.equals(item.getTag())) return item.getNotification();
        }
        return null;
    }
    private int dp(int value) { return Math.round(getResources().getDisplayMetrics().density * value); }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        Notification call = incoming();
        if (call == null) { finish(); return; }
        LinearLayout layout = new LinearLayout(this);
        layout.setBackgroundColor(Color.rgb(22, 23, 29));
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setPadding(dp(28), dp(28), dp(28), dp(28));
        android.widget.ImageView mark = new android.widget.ImageView(this);
        mark.setImageResource(R.mipmap.ic_launcher);
        layout.addView(mark, dp(72), dp(72));
        TextView title = new TextView(this);
        title.setText("Chamada no Nexora");
        title.setTextSize(28);
        title.setTextColor(Color.WHITE);
        title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        title.setGravity(Gravity.CENTER);
        title.setPadding(0, dp(24), 0, dp(32));
        layout.addView(title);
        if (call.actions != null) for (Notification.Action action : call.actions) {
            String label = String.valueOf(action.title);
            if (!label.equals("Atender") && !label.equals("Recusar")) continue;
            Button button = new Button(this);
            button.setText(label);
            button.setAllCaps(false);
            button.setTextColor(Color.WHITE);
            button.setBackgroundTintList(android.content.res.ColorStateList.valueOf(
                    label.equals("Atender") ? 0xff23634d : 0xff793740));
            button.setOnClickListener(view -> {
                try { if (incoming() != null) action.actionIntent.send(); }
                catch (PendingIntent.CanceledException ignored) { }
                finish();
            });
            layout.addView(button, dp(240), dp(58));
        }
        setContentView(layout);
    }
    @Override protected void onResume() { super.onResume(); handler.postDelayed(check, 700); }
    @Override protected void onPause() { handler.removeCallbacks(check); super.onPause(); }
}
