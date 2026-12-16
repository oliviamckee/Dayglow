package app.daytrail.planner;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

// Use a separate task so the launcher's CLEAR_TASK flag leaves Dayglow intact.
public final class DismissShortcut extends Activity {
    static final String ACTION = "app.daytrail.planner.ALARM_DISMISSED";

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (saved == null && ACTION.equals(getIntent().getAction())) {
            startActivity(new Intent(this, MainActivity.class)
                .setAction(ACTION)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        }
        finish();
    }
}
