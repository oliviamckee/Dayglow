package app.daytrail.planner;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import org.json.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;

public class ReminderReceiver extends BroadcastReceiver {
    static final String CHANNEL = "daily_plan";
    static final String FIRE = "app.daytrail.planner.REMIND";
    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("plan", Context.MODE_PRIVATE);
    }
    static NotificationManager manager(Context c) { return c.getSystemService(NotificationManager.class); }
    static boolean enabled(Context c) {
        NotificationManager m = manager(c);
        NotificationChannel channel = m.getNotificationChannel(CHANNEL);
        return m.areNotificationsEnabled() && channel != null && channel.getImportance() != 0;
    }
    static boolean exact(Context c) {
        return Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    static Notification.Builder builder(Context c, String key, String title, String text) {
        Intent open = new Intent(c, MainActivity.class).setData(Uri.fromParts("daytrail", key, null));
        PendingIntent tap = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder note = new Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.notice).setContentTitle(title).setContentText(text)
            .setContentIntent(tap).setAutoCancel(true).setCategory(Notification.CATEGORY_REMINDER)
            .setVisibility(Notification.VISIBILITY_PRIVATE).setTimeoutAfter(3600000);
        if (Build.VERSION.SDK_INT>=29) note.setAllowSystemGeneratedContextualActions(false);
        return note;
    }
    static void notifyUser(Context c, String key, String title, String text) {
        if (!enabled(c)) return;
        Notification note = builder(c,key,title,text).build();
        try { manager(c).notify(key, 1, note); }
        catch (SecurityException denied) { Log.w("Dayglow", "Notifications unavailable", denied); }
    }

    // Keep a single system alarm. A delayed broadcast also delivers intervening due items.
    static synchronized void refresh(Context c, String newData, boolean resetClock) {
        SharedPreferences storage = prefs(c);
        long now = System.currentTimeMillis();
        long previous = storage.getLong("next", 0);
        boolean due = !resetClock && previous > 0 && previous <= now;
        long from = due ? Math.max(previous - 1, now - 3600000) : now;
        String data = newData != null ? newData : storage.getString("data", "{}");
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        PendingIntent pending = PendingIntent.getBroadcast(c, 1,
            new Intent(c, ReminderReceiver.class).setAction(FIRE), PendingIntent.FLAG_IMMUTABLE);
        long next = Long.MAX_VALUE;
        WakeSync wake;
        CareActions.Batch batch;
        try {
            JSONObject state = new JSONObject(data);
            JSONArray items = state.optJSONArray("items");
            Set<String> excluded = new HashSet<>();
            JSONObject meals=new JSONObject(storage.getString(MealActions.LOG,"{}"));
            for (Iterator<String> keys=meals.keys();keys.hasNext();) excluded.add(keys.next());
            JSONObject log = state.optJSONObject("log");
            if (log != null) for (Iterator<String> keys = log.keys(); keys.hasNext();) excluded.add(keys.next());
            JSONObject run = state.optJSONObject("run");
            if (run != null) excluded.add(run.getString("key"));
            ZoneId zone = ZoneId.systemDefault();
            wake = new WakeSync(c, items, state.optJSONObject("wakeLog"), now, zone, storage);
            JSONObject meds = state.optJSONObject("meds");
            JSONArray careItems = meds == null ? null : meds.optJSONArray("items");
            JSONObject checks = meds == null ? null : meds.optJSONObject("checks");
            batch = new CareActions.Batch(storage.getString(CareActions.ACTIVE,"{}"), careItems, checks, now, resetClock,wake.goal,zone);
            if (checks != null) for (Iterator<String> keys = checks.keys(); keys.hasNext();) excluded.add(keys.next());
            Schedule.Alerts alerts = new Schedule.Alerts();
            int count = careItems == null ? 0 : careItems.length();
            int total = count + (items == null ? 0 : items.length());
            for (int i = 0; i < total; i++) {
                boolean care = i < count;
                JSONObject item = care ? careItems.getJSONObject(i) : items.getJSONObject(i-count);
                int lead = item.getInt("lead");
                if (lead < 0) continue;
                int minute = item.getInt("minute");
                String id = item.getString("id"), days = item.getString("days"), once = item.optString("once");
                Schedule.SleepGoal goal=wake.goalFor(item);
                Schedule.Event e = Schedule.next(id, minute, days, once, lead, from, zone, excluded, wake.forItem(item), wake.fallback,goal);
                if (e != null && e.alarm <= now) {
                    String time = e.start.format(DateTimeFormatter.ofPattern("h:mm a", Locale.US));
                    if (care) {
                        // A routine-start alert opens the routine. Only direct care
                        // reminders at this instant belong in the check-off group.
                        String anchor = item.optString("link");
                        if ("feeding".equals(anchor)) anchor = meds.getJSONObject("feed").optString("link");
                        String wind=item.optString("wind");
                        if (!wind.isEmpty()) {
                            String key=wind+e.key.substring(e.key.lastIndexOf('@'));
                            if (alerts.plan(e.alarm,wind) && !excluded.contains(key))
                                notifyUser(c,key,item.optString("notice","Time for your routine"),
                                    "Open routine · Care scheduled for "+time);
                            alerts.care(e.alarm,"",wind);
                        } else {
                            alerts.care(e.alarm,anchor,"");
                            batch.add(e,item,time);
                        }
                    } else if (alerts.plan(e.alarm,id)) {
                        if(MealActions.meal(item)) MealActions.post(c,e,item.getString("name"),time,now);
                        else notifyUser(c, e.key, item.getString("name"), "Scheduled for " + time + " · Open your plan");
                    }
                    e = Schedule.next(id, minute, days, once, lead, now, zone, excluded, wake.forItem(item), wake.fallback,goal);
                }
                if (e != null) next = Math.min(next, e.alarm);
            }
        } catch (JSONException | DateTimeException error) {
            throw new IllegalArgumentException("Invalid plan", error);
        }
        if (next == Long.MAX_VALUE) next = 0;
        SharedPreferences.Editor update = storage.edit().putLong("next", next)
            .putString(WakeSync.PREF, wake.snapshot.toString());
        if (newData != null) update.putString("data", data);
        batch.persist(update);
        if (!update.commit()) throw new IllegalStateException("Unable to save plan");
        batch.publish(c);
        if (next == 0) { alarms.cancel(pending); return; }
        if (exact(c)) {
            try {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pending);
                return;
            } catch (SecurityException ignored) { /* Access changed during scheduling. */ }
        }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pending);
    }
    @Override public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if(Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) UpdateInstaller.clearCache(context);
        refresh(context, null, Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action));
    }
}
