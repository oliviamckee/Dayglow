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
    static final String ACTIVE = "planNotifications";
    private static final String DISMISS = "app.daytrail.planner.DISMISS_PLAN";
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
            .setContentIntent(tap).setCategory(Notification.CATEGORY_REMINDER)
            .setVisibility(Notification.VISIBILITY_PRIVATE);
        if (Build.VERSION.SDK_INT>=29) note.setAllowSystemGeneratedContextualActions(false);
        return note;
    }
    static Notification.Builder planBuilder(Context c,String key,String title,String text,long alarm,long now) {
        Intent dismiss=new Intent(c,ReminderReceiver.class).setAction(DISMISS)
            .setData(Uri.fromParts("daytrail",key,null)).putExtra("alarm",alarm);
        return builder(c,key,title,text).setOnlyAlertOnce(true)
            .setDeleteIntent(PendingIntent.getBroadcast(c,0,dismiss,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT))
            .setTimeoutAfter(Math.max(1,Schedule.expires(alarm,ZoneId.systemDefault())-now));
    }
    static void test(Context c) {
        if (enabled(c)) post(c,"test",builder(c,"test","Dayglow","Your reminders are ready.")
            .setAutoCancel(true).setTimeoutAfter(60000).build());
    }
    private static void post(Context c,String key,Notification note) {
        try { manager(c).notify(key, 1, note); }
        catch (SecurityException denied) { Log.w("Dayglow", "Notifications unavailable", denied); }
    }

    // Keep a single system alarm. A delayed broadcast also delivers intervening due items.
    static synchronized void refresh(Context c, String newData, boolean resetClock) {
        refresh(c,newData,resetClock,false);
    }
    static synchronized void refresh(Context c, String newData, boolean resetClock,boolean restore) {
        SharedPreferences storage = prefs(c);
        long now = System.currentTimeMillis();
        ZoneId zone = ZoneId.systemDefault();
        long previous = storage.getLong("next", 0);
        long from=Schedule.dayStart(now,zone)-1;
        long dueFrom=!resetClock && previous>0?Math.max(previous,from+1):Long.MAX_VALUE;
        String data = newData != null ? newData : storage.getString("data", "{}");
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        PendingIntent pending = PendingIntent.getBroadcast(c, 1,
            new Intent(c, ReminderReceiver.class).setAction(FIRE), PendingIntent.FLAG_IMMUTABLE);
        long next = Long.MAX_VALUE;
        WakeSync wake;
        CareActions.Batch batch;
        JSONObject prior,active=new JSONObject();
        List<Runnable> posts=new ArrayList<>();
        try {
            prior=new JSONObject(storage.getString(ACTIVE,"{}"));
            JSONObject state = new JSONObject(data);
            JSONArray items = state.optJSONArray("items");
            Set<String> excluded = new HashSet<>();
            JSONObject meals=new JSONObject(storage.getString(MealActions.LOG,"{}"));
            for (Iterator<String> keys=meals.keys();keys.hasNext();) excluded.add(keys.next());
            JSONObject log = state.optJSONObject("log");
            if (log != null) for (Iterator<String> keys = log.keys(); keys.hasNext();) excluded.add(keys.next());
            JSONObject run = state.optJSONObject("run");
            if (run != null && !prior.has(run.getString("key"))) excluded.add(run.getString("key"));
            wake = new WakeSync(c, items, state.optJSONObject("wakeLog"), now, zone, storage);
            JSONObject meds = state.optJSONObject("meds");
            JSONArray careItems = meds == null ? null : meds.optJSONArray("items");
            JSONObject checks = meds == null ? null : meds.optJSONObject("checks");
            batch = new CareActions.Batch(storage.getString(CareActions.ACTIVE,"{}"), careItems, checks, now, resetClock,wake.goal,zone);
            Set<String> checked=new HashSet<>(excluded);
            if (checks != null) for (Iterator<String> keys = checks.keys(); keys.hasNext();) checked.add(keys.next());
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
                String wind=care?item.optString("wind"):"";
                Set<String> skip=care && wind.isEmpty()?checked:excluded;
                Schedule.Event e = Schedule.next(id, minute, days, once, lead, from, zone, skip, wake.forItem(item), wake.fallback,goal);
                while (e != null && e.alarm <= now) {
                    String time = e.start.format(DateTimeFormatter.ofPattern("h:mm a", Locale.US));
                    if (care && wind.isEmpty()) {
                        String anchor = item.optString("link");
                        if ("feeding".equals(anchor)) anchor = meds.getJSONObject("feed").optString("link");
                        alerts.care(e.alarm,anchor,"");
                        if (e.alarm>=dueFrom && enabled(c)) batch.add(e,item,time);
                    } else {
                        String target=care?wind:id;
                        String key=care?wind+e.key.substring(e.key.lastIndexOf('@')):e.key;
                        boolean meal=!care && MealActions.meal(item);
                        boolean show=alerts.plan(e.alarm,target,meal) && !excluded.contains(key);
                        if (care) alerts.care(e.alarm,"",wind);
                        // Replay only still-unread reminders on restart. A normal
                        // refresh must never bring back a swiped notification.
                        boolean pendingBefore=prior.optLong(key,-1)==e.alarm;
                        if (show && (pendingBefore || e.alarm>=dueFrom) && enabled(c)) {
                            active.put(key,e.alarm);
                            if (!pendingBefore || restore) {
                                Schedule.Event event=e;
                                String title=care?item.optString("notice","Time for your routine"):item.getString("name");
                                String body=care?"Open routine · Care scheduled for "+time:"Scheduled for "+time+" · Open your plan";
                                if (meal) posts.add(()->MealActions.post(c,event,title,time,now));
                                else posts.add(()->post(c,key,planBuilder(c,key,title,body,event.alarm,now).build()));
                            }
                        }
                    }
                    e = Schedule.next(id, minute, days, once, lead, e.alarm, zone, skip, wake.forItem(item), wake.fallback,goal);
                }
                if (e != null) next = Math.min(next, e.alarm);
            }
        } catch (JSONException | DateTimeException error) {
            throw new IllegalArgumentException("Invalid plan", error);
        }
        if (next == Long.MAX_VALUE) next = 0;
        SharedPreferences.Editor update = storage.edit().putLong("next", next)
            .putString(ACTIVE,active.toString())
            .putString(WakeSync.PREF, wake.snapshot.toString());
        if (newData != null) update.putString("data", data);
        batch.persist(update);
        if (!update.commit()) throw new IllegalStateException("Unable to save plan");
        for (Iterator<String> keys=prior.keys();keys.hasNext();) {
            String key=keys.next();
            if (!active.has(key)) manager(c).cancel(key,1);
        }
        for (Runnable post:posts) post.run();
        batch.publish(c,restore);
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
        if (DISMISS.equals(action) && intent.getData()!=null) {
            synchronized(ReminderReceiver.class) {
                SharedPreferences storage=prefs(context);
                String key=intent.getData().getSchemeSpecificPart();
                try {
                    JSONObject active=new JSONObject(storage.getString(ACTIVE,"{}"));
                    if (active.optLong(key,-1)==intent.getLongExtra("alarm",0)) {
                        active.remove(key);
                        storage.edit().putString(ACTIVE,active.toString()).apply();
                    }
                } catch (JSONException ignored) {}
            }
            return;
        }
        if(Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) UpdateInstaller.clearCache(context);
        refresh(context,null,Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action),
            Intent.ACTION_BOOT_COMPLETED.equals(action));
    }
}
