package app.daytrail.planner;

import android.app.Activity;
import android.content.*;
import android.os.Bundle;
import org.json.*;

public final class HomeShortcut extends Activity {
    static final String ARRIVE="app.daytrail.planner.ARRIVE_HOME";
    static final String LEAVE="app.daytrail.planner.LEAVE_WORK";
    static final String LEFT="departureTime";

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        try {
            if (saved!=null || (getIntent().getFlags()&Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY)!=0) return;
            SharedPreferences prefs=ReminderReceiver.prefs(this);
            long now=System.currentTimeMillis();
            String action=getIntent().getAction();
            if (LEAVE.equals(action)) {
                prefs.edit().putLong(LEFT,now).apply();
            } else if (ARRIVE.equals(action)) {
                JSONObject settings=new JSONObject(prefs.getString("data","{}")).optJSONObject("home");
                boolean paired=settings!=null && settings.optBoolean("paired");
                if (!ArrivalGate.allow(paired,prefs.getLong(LEFT,0),now)) return;
                startActivity(new Intent(this,MainActivity.class).setAction(ARRIVE)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP));
            }
        } catch (JSONException invalidPlan) {
            // Leave the original plan intact if preferences are unavailable.
        } finally { finish(); }
    }
}
