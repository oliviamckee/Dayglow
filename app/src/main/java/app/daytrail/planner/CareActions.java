package app.daytrail.planner;

import android.app.*;
import android.content.*;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import android.widget.Toast;
import org.json.*;
import java.time.*;
import java.util.*;

/** Private broadcast actions. Checking one occurrence never launches MainActivity. */
public final class CareActions extends BroadcastReceiver {
    static final String CHANGED = "careChanged";
    static final String ACTIVE = "careNotifications";
    private static final String CHECK = "app.daytrail.planner.CHECK";
    private static final String DISMISS = "app.daytrail.planner.DISMISS";

    static JSONObject checks(SharedPreferences store) throws JSONException {
        JSONObject meds = new JSONObject(store.getString("data","{}")).optJSONObject("meds");
        JSONObject log = meds == null ? null : meds.optJSONObject("checks");
        return log == null ? new JSONObject() : log;
    }

    // The WebView may still hold the plan it loaded before a notification tap.
    // Merge only the checkbox actually edited, including an intentional undo.
    static void saveFromApp(Context c, String raw, String key) throws JSONException {
        synchronized (ReminderReceiver.class) {
            JSONObject state = new JSONObject(raw);
            mergeChecks(state.getJSONObject("meds"),checks(ReminderReceiver.prefs(c)),key);
            ReminderReceiver.refresh(c,state.toString(),false);
        }
    }

    static void mergeChecks(JSONObject meds, JSONObject saved, String key) throws JSONException {
        if (key != null && key.startsWith("history:")) {
            JSONObject edit=new JSONObject(key.substring(8));
            String from=edit.getString("from"),to=edit.getString("to");
            JSONObject old=saved.optJSONObject(from);
            if ((!from.isEmpty() && (old==null || old.getLong("at")!=edit.getLong("at"))) ||
                (!to.isEmpty() && !from.equals(to) && saved.has(to)))
                throw new JSONException("Care log changed during edit");
            JSONObject entry=to.isEmpty()?null:meds.getJSONObject("checks").getJSONObject(to);
            if (!from.isEmpty()) saved.remove(from);
            if (entry!=null) saved.put(to,entry);
        } else if (key != null && key.startsWith("move:")) {
            String from=key.substring(5);
            int split=from.lastIndexOf('@');
            String to=from.substring(0,split+1)+LocalDate.parse(from.substring(split+1)).minusDays(1);
            JSONObject original=saved.optJSONObject(from);
            JSONObject moved=meds.getJSONObject("checks").optJSONObject(to);
            if (original==null || moved==null || saved.has(to) || original.getLong("at")!=moved.getLong("at"))
                throw new JSONException("Care log changed. Review it before moving this check.");
            saved.put(to,original);
            saved.remove(from);
        } else if (key != null && !key.isEmpty()) {
            JSONObject entry=meds.getJSONObject("checks").optJSONObject(key);
            // A tap may have arrived while a routine step or checkbox was being saved.
            if (entry==null) saved.remove(key);
            else if (!saved.has(key)) saved.put(key,entry);
        }
        meds.put("checks",saved);
    }

    // Ignore JSON property ordering and unrelated edits to the user's plan.
    private static String snapshot(JSONObject item) throws JSONException {
        JSONArray values=new JSONArray();
        for (String field:new String[]{"name","actionLabel","lead","minute","link","days","once"})
            values.put(item.optString(field));
        return values.toString();
    }

    private static JSONObject current(JSONArray items, String key) throws JSONException {
        if (items != null) for (int i=0;i<items.length();i++) {
            JSONObject item = items.getJSONObject(i);
            if (key.startsWith(item.getString("id")+"@")) return item;
        }
        return null;
    }

    // Keep only live buttons. Persisting these alongside the plan makes a tap
    // work after Android has stopped the process and makes repeated taps safe.
    static final class Batch {
        final JSONObject groups;
        final Set<String> changed = new HashSet<>();
        final long now;
        final Schedule.SleepGoal goal;

        Batch(String previous, JSONArray items, JSONObject checks, long now, boolean reset) throws JSONException {
            this(previous,items,checks,now,reset,null,ZoneId.systemDefault());
        }
        Batch(String previous, JSONArray items, JSONObject checks, long now, boolean reset,
              Schedule.SleepGoal goal, ZoneId zone) throws JSONException {
            this.now = now;
            this.goal=goal;
            groups = new JSONObject(previous);
            for (Iterator<String> g=groups.keys();g.hasNext();) {
                String tag=g.next();
                JSONObject group=groups.getJSONObject(tag);
                long alarm=Long.parseLong(tag);
                for (Iterator<String> it=group.keys();it.hasNext();) {
                    String key=it.next();
                    JSONObject m=current(items,key);
                    JSONObject entry=group.getJSONObject(key);
                    if (reset || !Schedule.live(alarm,now,zone) || m==null || !m.optString("wind").isEmpty() || (checks!=null && checks.has(key))
                        || !entry.getString("snapshot").equals(snapshot(m))
                        || goalMoved(m,entry,key,alarm,zone)) {
                        it.remove();
                        changed.add(tag);
                    }
                }
                if (group.length()==0) g.remove();
            }
        }

        // An alarm change can reschedule a care item without changing its base fields.
        private boolean goalMoved(JSONObject m, JSONObject entry, String key, long alarm, ZoneId zone) {
            if (goal==null || !goal.id.equals(m.optString("link"))) return entry.optBoolean("goal");
            LocalDate night=LocalDate.parse(key.substring(key.lastIndexOf('@')+1));
            return goal.start(night,m.optInt("minute"),zone).minusMinutes(m.optInt("lead"))
                .toInstant().toEpochMilli()!=alarm;
        }

        void add(Schedule.Event e, JSONObject m, String time) throws JSONException {
            if (!m.optString("wind").isEmpty()) return;
            String tag=Long.toString(e.alarm);
            JSONObject group=groups.optJSONObject(tag);
            if (group==null) { group=new JSONObject();groups.put(tag,group); }
            group.put(e.key,new JSONObject().put("snapshot",snapshot(m)).put("time",time)
                .put("goal",goal!=null && goal.id.equals(m.optString("link")))
                .put("label",m.optString("actionLabel","Done")).put("title",m.optString("notice","Dayglow"))
                .put("early",m.optInt("lead")>0));
            changed.add(tag);
        }

        void persist(SharedPreferences.Editor editor) {
            if (!changed.isEmpty()) editor.putString(ACTIVE,groups.toString());
        }

        void publish(Context c, boolean restore) {
            if (restore) for (Iterator<String> tags=groups.keys();tags.hasNext();) changed.add(tags.next());
            for (String tag:changed) {
                JSONObject group=groups.optJSONObject(tag);
                if (group==null) ReminderReceiver.manager(c).cancel("care-"+tag,1);
                else if (ReminderReceiver.enabled(c)) {
                    try { post(c,tag,group,Schedule.expires(Long.parseLong(tag),ZoneId.systemDefault())-now); }
                    catch (SecurityException | JSONException e) { Log.w("Dayglow","Care notification unavailable",e); }
                }
            }
        }
    }

    private static PendingIntent action(Context c, String tag, String key) {
        Intent intent=new Intent(c,CareActions.class).setAction(key.isEmpty()?DISMISS:CHECK)
            .setData(new Uri.Builder().scheme("daytrail").authority("care").appendPath(tag).appendPath(key).build())
            .putExtra("group",tag).putExtra("key",key);
        return PendingIntent.getBroadcast(c,0,intent,PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static void post(Context c, String tag, JSONObject group, long timeout) throws JSONException {
        String first=group.keys().next();
        JSONObject row=group.getJSONObject(first);
        String when=(row.getBoolean("early")?"Checklist for ":"")+row.getString("time");
        String text=when+" · "+group.length()+(group.length()==1?" item left":" items left");
        Notification.Builder b=ReminderReceiver.builder(c,first,row.getString("title"),text)
            .setDeleteIntent(action(c,tag,"")).setOnlyAlertOnce(true).setTimeoutAfter(Math.max(1,timeout))
            .setAutoCancel(false);
        int n=0;
        for (Iterator<String> it=group.keys();it.hasNext() && n<3;n++) {
            String key=it.next();
            String label=group.getJSONObject(key).getString("label");
            Notification.Action.Builder button=new Notification.Action.Builder(
                Icon.createWithResource(c,R.drawable.notice),label,action(c,tag,key));
            if (Build.VERSION.SDK_INT>=31) button.setAuthenticationRequired(true);
            b.addAction(button.build());
        }
        ReminderReceiver.manager(c).notify("care-"+tag,1,b.build());
    }

    static boolean record(JSONObject meds, JSONObject group, String key, long alarm, long now, ZoneId zone) throws JSONException {
        JSONObject log=meds.getJSONObject("checks");
        JSONObject m=current(meds.getJSONArray("items"),key);
        if (!group.has(key) || m==null || !m.optString("wind").isEmpty() || log.has(key) || !Schedule.live(alarm,now,zone) ||
            !group.getJSONObject(key).getString("snapshot").equals(snapshot(m))) return false;
        LocalTime time=Instant.ofEpochMilli(now).atZone(zone).toLocalTime();
        log.put(key,new JSONObject().put("name",m.getString("name")).put("at",now).put("source","notification")
            .put("minute",time.getHour()*60+time.getMinute()));
        return true;
    }

    @Override public void onReceive(Context c, Intent intent) {
        String tag=intent.getStringExtra("group"),key=intent.getStringExtra("key");
        if (tag==null || key==null) return;
        synchronized (ReminderReceiver.class) {
            SharedPreferences store=ReminderReceiver.prefs(c);
            try {
                JSONObject groups=new JSONObject(store.getString(ACTIVE,"{}"));
                JSONObject group=groups.optJSONObject(tag);
                if (DISMISS.equals(intent.getAction())) {
                    if (group==null) return;
                    groups.remove(tag);
                    store.edit().putString(ACTIVE,groups.toString()).apply();
                    return;
                }
                if (!CHECK.equals(intent.getAction())) return;
                long now=System.currentTimeMillis(),alarm=Long.parseLong(tag);
                JSONObject state=new JSONObject(store.getString("data","{}"));
                JSONObject meds=state.getJSONObject("meds");
                if (group==null || !record(meds,group,key,alarm,now,ZoneId.systemDefault())) {
                    String message=meds.getJSONObject("checks").has(key)?"Already checked in Meds":
                        "Reminder expired or changed. Check the Meds log.";
                    Toast.makeText(c,message,Toast.LENGTH_LONG).show();
                    return;
                }
                // Save the tap and notify the live screen in the same transaction.
                // Alarm scheduling or rebuilding a grouped notification can fail independently.
                if (!store.edit().putString("data",state.toString())
                    .putLong(CHANGED,store.getLong(CHANGED,0)+1).commit())
                    throw new IllegalStateException("Unable to save check-in");
                Toast.makeText(c,"Saved in Meds & care",Toast.LENGTH_SHORT).show();
                try { ReminderReceiver.refresh(c,null,false); }
                catch (RuntimeException e) { Log.w("Dayglow","Could not refresh reminders after check-in",e); }
            } catch (JSONException | RuntimeException e) {
                Log.w("Dayglow","Care check-in failed",e);
                Toast.makeText(c,"Open Meds & care to check the log",Toast.LENGTH_LONG).show();
            }
        }
    }
}
