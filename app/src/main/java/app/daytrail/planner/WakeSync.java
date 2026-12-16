package app.daytrail.planner;

import android.app.AlarmManager;
import android.content.*;
import java.time.*;
import java.util.*;
import org.json.*;

final class WakeSync {
    static final String PREF="wake";
    final String id;
    final int fallback;
    final Map<LocalDate,Integer> times=new HashMap<>();
    final JSONObject snapshot=new JSONObject();
    Schedule.SleepGoal goal;

    WakeSync(Context c, JSONArray items, JSONObject log, long now, ZoneId zone, SharedPreferences storage) throws JSONException {
        JSONObject wake=null,bed=null;
        if (items!=null) for(int k=0;k<items.length();k++) {
            JSONObject i=items.getJSONObject(k);
            if (!"time".equals(i.optString("kind"))) continue;
            if (i.optBoolean("sync") || (wake==null && i.optBoolean("wake"))) wake=i;
            if (i.optBoolean("bedtime") && i.optBoolean("followAlarm") &&
                i.optInt("sleepGoal")>0 && i.optInt("sleepGoal")<1440) bed=i;
        }
        boolean sync=wake!=null && wake.optBoolean("sync");
        WakeJob.configure(c,sync || (wake!=null && bed!=null));
        id=wake==null?"":wake.getString("id");
        fallback=wake==null?0:wake.getInt("time");
        if (wake==null) return;
        snapshot.put("id",id);
        if (sync || bed!=null) {
            long alarm=0;
            try {
                AlarmManager.AlarmClockInfo info=c.getSystemService(AlarmManager.class).getNextAlarmClock();
                if(info!=null) alarm=info.getTriggerTime();
            } catch(SecurityException ignored) {}
            JSONObject prior=new JSONObject(storage.getString(PREF,"{}"));
            Map<LocalDate,Integer> known=new HashMap<>();
            JSONObject old=prior.optJSONObject("times");
            if (id.equals(prior.optString("id")) && zone.getId().equals(prior.optString("zone")) && old!=null) {
                for(Iterator<String> it=old.keys();it.hasNext();) {
                    String day=it.next();
                    known.put(LocalDate.parse(day),old.getInt(day));
                }
            }
            WakeWindow result=new WakeWindow(now,alarm,zone,wake.optInt("from",240),wake.optInt("to",719),
                    wake.getString("days"),wake.optString("once"),known);
            times.putAll(result.times);
            JSONObject entries=new JSONObject();
            for(Map.Entry<LocalDate,Integer> entry:times.entrySet()) entries.put(entry.getKey().toString(),entry.getValue());
            snapshot.put("times",entries).put("zone",zone.getId()).put("status",result.status).put("next",alarm);
            // Snapshot scheduled alarms before wake-up logs or snoozes can affect them.
            if (bed!=null) goal=new Schedule.SleepGoal(bed.getString("id"),bed.getInt("time"),bed.getInt("sleepGoal"),times);
            if (!sync) times.clear();
        }
        // Keep actuals out of the phone-alarm snapshot. Yesterday's linked steps
        // can cross midnight, but older history cannot affect upcoming alarms.
        applyLog(times,log,wake,Instant.ofEpochMilli(now).atZone(zone).toLocalDate());
    }
    static void applyLog(Map<LocalDate,Integer> times, JSONObject log, JSONObject wake, LocalDate today) throws JSONException {
        // The notification schedule must use the same one-day override as Plan.
        // Leave the original alarm in the snapshot so the user can restore it.
        String ignored=wake.optString("ignoreAlarmDay");
        if (!ignored.isEmpty()) times.remove(LocalDate.parse(ignored));
        // The receiver can run before the first launch of an upgraded app.
        JSONObject up=wake.optJSONObject("up");
        if (up!=null) times.put(LocalDate.parse(up.getString("day")),up.getInt("minute"));
        if (log!=null) for (LocalDate day:new LocalDate[]{today.minusDays(1),today}) {
            JSONObject entry=log.optJSONObject(day.toString());
            if (entry!=null) times.put(day,entry.getInt("minute"));
        }
    }
    Map<LocalDate,Integer> forItem(JSONObject item) {
        if(!id.isEmpty() && (id.equals(item.optString("id")) || id.equals(item.optString("link")))) return times;
        return Collections.emptyMap();
    }
    Schedule.SleepGoal goalFor(JSONObject item) {
        return goal!=null && (goal.id.equals(item.optString("id")) ||
            goal.id.equals(item.optString("link")))?goal:null;
    }
}
