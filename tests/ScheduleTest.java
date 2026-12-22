package app.daytrail.planner;
import java.util.*;
import java.time.*;

class ScheduleTest {
    static ZoneId zone=ZoneId.of("America/Chicago");
    static long ms(String t) {return LocalDateTime.parse(t).atZone(zone).toInstant().toEpochMilli();}
    static void check(boolean good) {if(!good) throw new AssertionError();}
    public static void main(String[] args) {
        long now=ms("2026-12-15T07:00");
        Schedule.Event e=Schedule.next("wake",480,"12345","",15,now,zone,Collections.emptySet());
        check(e.alarm==ms("2026-12-15T07:45"));
        check(Schedule.next("wake",480,"12345","",15,e.alarm,zone,Collections.emptySet()).alarm==ms("2026-12-16T07:45"));
        check(Schedule.next("wake",480,"12345","",15,now,zone,Set.of("wake@2026-12-15")).alarm==ms("2026-12-16T07:45"));
        check(Schedule.next("bed",-10,"3","",5,now,zone,Set.of()).alarm==ms("2026-12-15T23:45"));
        check(Schedule.next("late",1460,"2","",30,now,zone,Set.of()).alarm==ms("2026-12-15T23:50"));
        check(Schedule.next("x",1200,"06","",0,now,zone,Set.of()).alarm==ms("2026-12-19T20:00"));
        check(Schedule.next("once",720,"","2027-02-01",0,now,zone,Set.of()).alarm==ms("2027-02-01T12:00"));
        check(Schedule.next("expired",360,"","2026-12-15",0,now,zone,Set.of())==null);
        check(Schedule.next("off",720,"12345","",-1,now,zone,Set.of())==null);
        check(Schedule.next("dst",150,"0","",0,ms("2027-03-13T23:00"),zone,Set.of()).alarm==ms("2027-03-14T03:30"));
        LocalDate tue=LocalDate.parse("2026-12-15");
        LocalDate wed=tue.plusDays(1);
        long before=ms("2026-12-15T06:00");
        WakeWindow first=new WakeWindow(before,now,zone,240,719,"0123456","",Map.of());
        check(first.times.get(tue)==420);
        WakeWindow changed=new WakeWindow(before,ms("2026-12-15T07:15"),zone,240,719,"0123456","",first.times);
        check(changed.times.get(tue)==435);
        check(new WakeWindow(before,0,zone,240,719,"0123456","",first.times).times.isEmpty());
        check(new WakeWindow(before,now,zone,240,719,"06","",Map.of()).status.equals("day"));
        check(new WakeWindow(before,ms("2026-12-15T14:00"),zone,240,719,"0123456","",first.times).status.equals("outside"));
        WakeWindow snooze=new WakeWindow(now,ms("2026-12-15T07:10"),zone,240,719,"0123456","",first.times);
        check(snooze.times.get(tue)==420 && snooze.status.equals("fixed"));
        WakeWindow both=new WakeWindow(now,ms("2026-12-16T08:00"),zone,240,719,"0123456","",snooze.times);
        check(both.times.get(tue)==420 && both.times.get(wed)==480);
        both.times.put(tue,445);
        check(Schedule.next("morning",425,"0123456","",0,now,zone,Set.of(),both.times,420).alarm==ms("2026-12-15T07:30"));
        check(Schedule.next("morning",425,"0123456","",10,ms("2026-12-15T08:00"),zone,Set.of(),both.times,420).alarm==ms("2026-12-16T07:55"));
        check(Schedule.next("cross",425,"0123456","",0,ms("2026-12-16T00:00"),zone,Set.of(),Map.of(tue,1438),420).alarm==ms("2026-12-16T00:03"));
        check(WakeWindow.matches(30,1380,90) && !WakeWindow.matches(100,1380,90));
        check(ArrivalGate.allow(false,0,now));
        check(!ArrivalGate.allow(true,0,now));
        check(ArrivalGate.allow(true,now-3600000,now));
        check(!ArrivalGate.allow(true,now-86400000,now));
        check(!ArrivalGate.allow(true,now+1000,now));
        Schedule.Alerts alerts=new Schedule.Alerts();
        long dinner=ms("2026-12-15T19:00");
        check(alerts.care(dinner-3600000,"dinner",""));
        check(!alerts.care(dinner-3600000,"dinner",""));
        check(alerts.care(dinner,"dinner",""));
        check(!alerts.plan(dinner,"dinner"));
        check(alerts.plan(dinner,"dinner",true));
        check(Schedule.live(dinner,ms("2026-12-16T03:59"),zone));
        check(!Schedule.live(dinner,ms("2026-12-16T04:00"),zone));
        check(Schedule.expires(dinner,zone)==ms("2026-12-16T04:00"));
        check(Schedule.expires(ms("2026-12-16T00:10"),zone)==ms("2026-12-16T04:00"));
        check(Schedule.expires(ms("2026-03-07T19:00"),zone)==ms("2026-03-08T04:00"));
        check(Schedule.expires(ms("2026-11-01T01:30"),zone)==ms("2026-11-01T04:00"));
        check(alerts.plan(dinner,"other"));
        check(alerts.care(dinner+3600000,"feeding",""));
        Schedule.Event bedtime=Schedule.next("med-bed",1350,"0123456","",20,now,zone,Set.of());
        check(bedtime.alarm==ms("2026-12-15T22:10"));
        check(alerts.care(bedtime.alarm,"bed","wind") && !alerts.plan(bedtime.alarm,"wind"));
        check(Schedule.next("med-bed",1350,"0123456","",20,now,zone,Set.of(bedtime.key)).alarm==ms("2026-12-16T22:10"));
        check(Schedule.next("med-cat",-30,"3","",0,now,zone,Set.of()).alarm==ms("2026-12-15T23:30"));
        // A goal uses the scheduled alarm before a wake check-in overwrites the morning plan.
        Map<LocalDate,Integer> matched=new HashMap<>(Map.of(wed,420));
        Schedule.SleepGoal goal=new Schedule.SleepGoal("bed",1350,480,matched);
        matched.put(wed,540);
        check(goal.start(tue,1350,zone).toInstant().toEpochMilli()==ms("2026-12-15T23:00"));
        check(goal.start(wed,1350,zone).toInstant().toEpochMilli()==ms("2026-12-16T22:30"));
        Schedule.SleepGoal late=new Schedule.SleepGoal("bed",1350,480,matched);
        Schedule.Event care=Schedule.next("med-bed",1350,"0123456","",20,now,zone,Set.of(),Map.of(),0,late);
        check(care.alarm==ms("2026-12-16T00:40") && care.key.equals("med-bed@2026-12-15"));
        check(Schedule.next("night",1330,"2","",0,now,zone,Set.of(),Map.of(),0,late).alarm==care.alarm);
        check(Schedule.next("med-bed",1350,"0123456","",20,now,zone,Set.of(care.key),Map.of(),0,late)
            .alarm==ms("2026-12-16T22:10"));
        check(Schedule.next("med-bed",1350,"0123456","",20,ms("2026-12-16T00:20"),zone,Set.of(),Map.of(),0,late).alarm==care.alarm);
        LocalDate spring=LocalDate.parse("2027-03-14"),fall=LocalDate.parse("2027-11-07");
        Schedule.SleepGoal dstGoal=new Schedule.SleepGoal("bed",1350,480,Map.of(spring,420,fall,420));
        check(dstGoal.start(spring.minusDays(1),1350,zone).toLocalTime().equals(LocalTime.of(22,0)));
        check(dstGoal.start(fall.minusDays(1),1350,zone).toLocalTime().equals(LocalTime.MIDNIGHT));
        System.out.println("Alarm, grouped care notifications, check-in and arrival checks passed.");
    }
}
