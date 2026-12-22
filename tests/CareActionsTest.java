package app.daytrail.planner;

import org.json.*;
import java.time.*;
import java.util.*;

class CareActionsTest {
    static void check(boolean ok) { if (!ok) throw new AssertionError(); }
    public static void main(String[] args) throws Exception {
        ZoneId zone=ZoneId.of("America/Chicago");
        ZonedDateTime at=LocalDateTime.parse("2026-12-15T18:00").atZone(zone);
        long alarm=at.toInstant().toEpochMilli(), now=alarm+180000;
        String tag=Long.toString(alarm);
        JSONArray items=new JSONArray();
        JSONObject checks=new JSONObject();
        JSONObject meds=new JSONObject().put("items",items).put("checks",checks);
        CareActions.Batch batch=new CareActions.Batch("{}",items,checks,alarm,false);
        for (String id:new String[]{"me","pet"}) {
            JSONObject m=new JSONObject().put("id",id).put("name",id).put("minute",1080)
                .put("actionLabel",id).put("lead",0);
            items.put(m);
            batch.add(new Schedule.Event(at,0,id+"@2026-12-15"),m,"6:00 PM");
        }
        JSONObject stale=new JSONObject(meds.toString());
        String saved=batch.groups.toString();
        JSONObject group=new JSONObject(saved).getJSONObject(tag);
        String me="me@2026-12-15",pet="pet@2026-12-15";
        check(group.length()==2);
        JSONObject routine=new JSONObject(items.getJSONObject(0).toString()).put("wind","evening");
        JSONArray linked=new JSONArray().put(routine).put(items.getJSONObject(1));
        CareActions.Batch mixed=new CareActions.Batch(saved,linked,checks,now,false);
        mixed.add(new Schedule.Event(at,0,me),routine,"6:00 PM");
        check(!mixed.groups.getJSONObject(tag).has(me) && mixed.groups.getJSONObject(tag).has(pet));
        check(!CareActions.record(new JSONObject().put("items",linked).put("checks",checks),group,me,alarm,now,zone));
        long reset=Schedule.expires(alarm,zone);
        check(!CareActions.record(meds,group,me,alarm,reset,zone));
        check(CareActions.record(new JSONObject(stale.toString()),group,me,alarm,reset-1,zone));
        check(new CareActions.Batch(saved,items,checks,alarm+7200000,false,null,zone).groups.has(tag));
        check(!new CareActions.Batch(saved,items,checks,reset,false,null,zone).groups.has(tag));
        check(!CareActions.record(meds,group,"me@2026-12-16",alarm,now,zone));
        check(CareActions.record(meds,group,me,alarm,now,zone));
        check(!CareActions.record(meds,group,me,alarm,now+1,zone));
        check(checks.length()==1 && checks.getJSONObject(me).getInt("minute")==1083);
        check(checks.getJSONObject(me).getLong("at")==now);
        check("notification".equals(checks.getJSONObject(me).getString("source")));
        CareActions.Batch next=new CareActions.Batch(saved,items,checks,now,false);
        check(next.groups.getJSONObject(tag).length()==1 && next.groups.getJSONObject(tag).has(pet));
        items.getJSONObject(1).put("minute",1200);
        check(!CareActions.record(meds,group,pet,alarm,now,zone));
        items.getJSONObject(1).put("minute",1080);
        check(CareActions.record(meds,group,pet,alarm,now+60000,zone));
        check(new CareActions.Batch(next.groups.toString(),items,checks,now+60000,false).groups.length()==0);
        CareActions.mergeChecks(stale,new JSONObject(checks.toString()),"");
        check(stale.getJSONObject("checks").length()==2);
        stale.getJSONObject("checks").remove(me);
        CareActions.mergeChecks(stale,new JSONObject(checks.toString()),me);
        check(stale.getJSONObject("checks").length()==1 && stale.getJSONObject("checks").has(pet));
        // A concurrent routine check must preserve both notification receipts.
        stale.getJSONObject("checks").put(me,new JSONObject().put("source","routine").put("at",now+60000));
        CareActions.mergeChecks(stale,new JSONObject(checks.toString()),me);
        check(stale.getJSONObject("checks").getJSONObject(me).getLong("at")==now);
        check(stale.getJSONObject("checks").length()==2);
        String night="bed@2026-12-15",tomorrow="bed@2026-12-16";
        JSONObject afterMidnight=new JSONObject().put("at",alarm+22500000L).put("minute",15);
        JSONObject nativeChecks=new JSONObject(checks.toString()).put(tomorrow,afterMidnight);
        JSONObject correction=new JSONObject().put("checks",new JSONObject().put(night,afterMidnight));
        // A corrected evening must not overwrite another check or a newer tap.
        nativeChecks.put(night,afterMidnight);
        try { CareActions.mergeChecks(correction,nativeChecks,"move:"+tomorrow);throw new AssertionError(); }
        catch (JSONException expected) {check(nativeChecks.has(tomorrow));}
        nativeChecks.remove(night);
        CareActions.mergeChecks(correction,nativeChecks,"move:"+tomorrow);
        check(nativeChecks.length()==3 && nativeChecks.has(me) && nativeChecks.has(pet));
        JSONObject med=new JSONObject().put("id","night").put("minute",1350).put("lead",20).put("link","bed");
        JSONArray nightItems=new JSONArray().put(med);
        Schedule.SleepGoal initial=new Schedule.SleepGoal("bed",1350,480,Map.of(at.toLocalDate().plusDays(1),420));
        Schedule.Event notice=new Schedule.Event(initial.start(at.toLocalDate(),1350,zone),20,"night@2026-12-15");
        CareActions.Batch active=new CareActions.Batch("{}",nightItems,checks,notice.alarm,false,initial,zone);
        active.add(notice,med,"11:00 PM");
        String displayed=active.groups.toString();
        check(new CareActions.Batch(displayed,nightItems,checks,notice.alarm+1,false,initial,zone).groups.length()==1);
        Schedule.SleepGoal later=new Schedule.SleepGoal("bed",1350,480,Map.of(at.toLocalDate().plusDays(1),510));
        check(new CareActions.Batch(displayed,nightItems,checks,notice.alarm+1,false,later,zone).groups.length()==0);
        check(!nativeChecks.has(tomorrow) && nativeChecks.getJSONObject(night).getInt("minute")==15);
        String added="am@2026-12-14";
        JSONObject manual=new JSONObject().put("source","manual").put("at",now-86400000L);
        JSONObject backdated=new JSONObject().put("checks",new JSONObject().put(added,manual));
        JSONObject edit=new JSONObject().put("from","").put("to",added).put("at",0);
        CareActions.mergeChecks(backdated,nativeChecks,"history:"+edit);
        check(nativeChecks.length()==4 && nativeChecks.has(added) && nativeChecks.has(pet));
        try { CareActions.mergeChecks(backdated,nativeChecks,"history:"+edit);throw new AssertionError(); }
        catch (JSONException expected) {check(nativeChecks.has(added));}
        JSONObject revised=new JSONObject().put("checks",new JSONObject().put(added,new JSONObject().put("at",now-90000000L)));
        edit.put("from",added).put("at",manual.getLong("at"));
        CareActions.mergeChecks(revised,nativeChecks,"history:"+edit);
        check(nativeChecks.getJSONObject(added).getLong("at")==now-90000000L);
        edit.put("to","");
        try { CareActions.mergeChecks(revised,nativeChecks,"history:"+edit);throw new AssertionError(); }
        catch (JSONException expected) {check(nativeChecks.has(added));}
        edit.put("at",now-90000000L);
        CareActions.mergeChecks(revised,nativeChecks,"history:"+edit);
        check(!nativeChecks.has(added) && nativeChecks.length()==3);
        long cutoff=alarm+13L*3600000;
        int off=android.app.usage.UsageEvents.Event.SCREEN_NON_INTERACTIVE;
        int on=android.app.usage.UsageEvents.Event.SCREEN_INTERACTIVE;
        long minute=60000L, bedtime=cutoff-540*minute;
        Bedtime.Night rest=new Bedtime.Night(cutoff);
        rest.event(off,cutoff-17L*3600000);
        rest.event(off,cutoff-45*minute);
        check(rest.estimate()==0);
        rest=new Bedtime.Night(cutoff);
        rest.event(off,bedtime-100*minute);
        rest.event(on,bedtime-40*minute);
        rest.event(off,bedtime);
        rest.event(on,cutoff-240*minute);
        rest.event(off,cutoff-237*minute);
        rest.event(on,cutoff-48*minute);
        check(rest.estimate()==bedtime);
        rest.event(off,cutoff-45*minute);
        rest.event(on,cutoff-1);
        rest.event(off,cutoff);
        check(rest.estimate()==bedtime);
        rest=new Bedtime.Night(cutoff);
        rest.event(off,bedtime);
        rest.event(on,cutoff-300*minute);
        check(rest.estimate()==0);
        rest.event(off,cutoff-240*minute);
        check(rest.estimate()==cutoff-240*minute);
        check(Schedule.next("bed",1350,"0123456","",20,alarm+22500000L,zone,
            Set.of(night)).start.toLocalDate().equals(at.toLocalDate().plusDays(1)));
        LocalDate day=at.toLocalDate();
        Map<LocalDate,Integer> wakeTimes=new HashMap<>();
        wakeTimes.put(day,420);
        wakeTimes.put(day.plusDays(1),480);
        JSONObject wakeLog=new JSONObject().put(day.toString(),new JSONObject().put("minute",540))
            .put(day.minusDays(1).toString(),new JSONObject().put("minute",465));
        WakeSync.applyLog(wakeTimes,wakeLog,new JSONObject(),day);
        check(wakeTimes.get(day)==540 && wakeTimes.get(day.minusDays(1))==465 && wakeTimes.get(day.plusDays(1))==480);
        long morning=day.atTime(8,0).atZone(zone).toInstant().toEpochMilli();
        check(Schedule.next("am",425,"0123456","",0,morning,zone,Set.of(),wakeTimes,420).start.toLocalTime().equals(LocalTime.of(9,5)));
        check(Schedule.next("am",425,"0123456","",0,alarm,zone,Set.of(),wakeTimes,420).start.toLocalTime().equals(LocalTime.of(8,5)));
        JSONObject regular=new JSONObject().put("ignoreAlarmDay",day.toString());
        wakeTimes.put(day,735);
        WakeSync.applyLog(wakeTimes,new JSONObject(),regular,day);
        check(!wakeTimes.containsKey(day) && wakeTimes.get(day.plusDays(1))==480);
        check(Schedule.next("am",425,"0123456","",0,morning-7200000,zone,Set.of(),wakeTimes,420).start.toLocalTime().equals(LocalTime.of(7,5)));
        WakeSync.applyLog(wakeTimes,wakeLog,regular,day);
        check(wakeTimes.get(day)==540);
        JSONObject dinner=new JSONObject().put("id","d").put("kind","time").put("name","Dinner")
            .put("icon","meal").put("minute",1080).put("lead",0).put("days","0123456");
        String mealKey="d@2026-12-15";
        check(MealActions.canRecord(dinner,"Dinner",mealKey,alarm,now,zone));
        check(MealActions.canRecord(dinner,"Dinner",mealKey,alarm,alarm+7200000,zone));
        check(MealActions.canRecord(dinner,"Dinner",mealKey,alarm,reset-1,zone));
        check(!MealActions.canRecord(dinner,"Dinner",mealKey,alarm,reset,zone));
        check(!MealActions.canRecord(dinner,"Dinner","d@2026-12-14",alarm,now,zone));
        check(!MealActions.canRecord(dinner,"Lunch",mealKey,alarm,now,zone));
        check(!MealActions.canRecord(dinner.put("minute",1090),"Dinner",mealKey,alarm,now,zone));
        check(!MealActions.canRecord(dinner.put("minute",1080).put("icon","home"),"Dinner",mealKey,alarm,now,zone));
        System.out.println("Meal actions, grouped care, stale taps, timestamps, stale saves, undo and date-specific wake times passed.");
    }
}
