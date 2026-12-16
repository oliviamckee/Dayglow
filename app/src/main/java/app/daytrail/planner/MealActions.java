package app.daytrail.planner;

import android.app.*;
import android.content.*;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.widget.Toast;
import java.time.*;
import java.util.Collections;
import org.json.*;

/** Meal check-ins are independent of both the care checklist and the recurring plan. */
public final class MealActions extends BroadcastReceiver {
    static final String LOG="meals";
    static boolean meal(JSONObject item) {
        return "time".equals(item.optString("kind")) && "meal".equals(item.optString("icon"))
            && !item.optBoolean("wake") && !item.optBoolean("bedtime");
    }
    static void post(Context c, Schedule.Event event, String name, String time, long now) {
        if (!ReminderReceiver.enabled(c)) return;
        String key=event.key;
        Intent intent=new Intent(c,MealActions.class).setData(Uri.fromParts("daytrail",key,null))
            .putExtra("alarm",event.alarm).putExtra("name",name);
        PendingIntent tap=PendingIntent.getBroadcast(c,0,intent,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Action.Builder action=new Notification.Action.Builder(Icon.createWithResource(c,R.drawable.notice),"Mark as eaten",tap);
        if(Build.VERSION.SDK_INT>=31) action.setAuthenticationRequired(true);
        Notification.Builder b=ReminderReceiver.builder(c,key,name,"Scheduled for "+time+" · Log your meal")
            .setTimeoutAfter(Math.max(1,event.alarm+3600000L-now));
        if(event.start.toLocalDate().equals(Instant.ofEpochMilli(now).atZone(event.start.getZone()).toLocalDate()))
            b.addAction(action.build());
        try { ReminderReceiver.manager(c).notify(key,1,b.build()); }
        catch (SecurityException ignored) { }
    }
    static boolean canRecord(JSONObject item, String name, String key, long alarm, long now, ZoneId zone) throws JSONException {
        if(!meal(item) || !item.getString("name").equals(name) || now<alarm || now-alarm>=3600000L) return false;
        Schedule.Event next=Schedule.next(item.getString("id"),item.getInt("minute"),item.getString("days"),
            item.optString("once"),item.getInt("lead"),alarm-1,zone,Collections.emptySet());
        return next!=null && next.alarm==alarm && next.key.equals(key) &&
            next.start.toLocalDate().equals(Instant.ofEpochMilli(now).atZone(zone).toLocalDate());
    }
    static boolean write(Context c,String key,int minute,int expected) {
        synchronized(ReminderReceiver.class) {
            SharedPreferences prefs=ReminderReceiver.prefs(c);
            try {
                JSONObject log=new JSONObject(prefs.getString(LOG,"{}"));
                if(minute < -1 || minute>=1440 || log.optInt(key,-1)!=expected) return false;
                if(minute==-1) log.remove(key); else log.put(key,minute);
                if(!prefs.edit().putString(LOG,log.toString()).commit()) return false;
                ReminderReceiver.manager(c).cancel(key,1);
                try { ReminderReceiver.refresh(c,null,false); }
                catch(RuntimeException ignored) { /* Already saved. Refresh again on resume. */ }
                return true;
            } catch(JSONException e) { return false; }
        }
    }
    @Override public void onReceive(Context c,Intent intent) {
        if(intent.getData()==null) return;
        String key=intent.getData().getSchemeSpecificPart();
        synchronized(ReminderReceiver.class) {
            try {
                JSONArray items=new JSONObject(ReminderReceiver.prefs(c).getString("data","{}")).getJSONArray("items");
                long now=System.currentTimeMillis();
                ZoneId zone=ZoneId.systemDefault();
                for(int i=0;i<items.length();i++) {
                    JSONObject item=items.getJSONObject(i);
                    if(!canRecord(item,intent.getStringExtra("name"),key,intent.getLongExtra("alarm",0),now,zone)) continue;
                    LocalTime t=Instant.ofEpochMilli(now).atZone(zone).toLocalTime();
                    if(write(c,key,t.getHour()*60+t.getMinute(),-1)) {
                        Toast.makeText(c,"Meal logged on your plan",Toast.LENGTH_SHORT).show();
                        return;
                    }
                }
            } catch(JSONException | RuntimeException ignored) { }
            Toast.makeText(c,"Check your meal on the daily plan",Toast.LENGTH_SHORT).show();
        }
    }
}
