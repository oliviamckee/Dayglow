package app.daytrail.planner;

import java.time.*;
import java.util.Set;

public final class Schedule {
    // Match the overnight care view. Use local calendar boundaries across DST.
    static long dayStart(long now, ZoneId zone) {
        ZonedDateTime date=Instant.ofEpochMilli(now).atZone(zone);
        LocalDate day=date.toLocalDate();
        if (date.getHour()<4) day=day.minusDays(1);
        return day.atTime(4,0).atZone(zone).toInstant().toEpochMilli();
    }
    static long expires(long alarm, ZoneId zone) {
        return Instant.ofEpochMilli(dayStart(alarm,zone)).atZone(zone).toLocalDate()
            .plusDays(1).atTime(4,0).atZone(zone).toInstant().toEpochMilli();
    }
    static boolean live(long alarm,long now,ZoneId zone) {
        return alarm<=now && alarm>=dayStart(now,zone);
    }
    // The date of a goal-based evening stays fixed even when the alarm
    // shifts bedtime to the early hours of the next calendar day.
    static final class SleepGoal {
        final String id;
        final int usual, minutes;
        final java.util.Map<LocalDate,Integer> alarms;
        SleepGoal(String id,int usual,int minutes,java.util.Map<LocalDate,Integer> alarms) {
            this.id=id;
            this.usual=usual;
            this.minutes=minutes;
            this.alarms=new java.util.HashMap<>(alarms);
        }
        ZonedDateTime start(LocalDate night,int minute,ZoneId zone) {
            LocalDate morning=night.plusDays(1);
            Integer alarm=alarms.get(morning);
            if (alarm==null) {
                return night.atStartOfDay().plusMinutes(minute+(usual<720?1440:0)).atZone(zone);
            }
            return morning.atStartOfDay().plusMinutes(alarm).atZone(zone)
                .minusMinutes(minutes).plusMinutes(minute-usual);
        }
    }
    // A meal and a care check are different actions even when they coincide.
    static final class Alerts {
        private final Set<Long> careTimes = new java.util.HashSet<>();
        private final Set<String> covered = new java.util.HashSet<>();
        boolean care(long time, String anchor, String wind) {
            if (!anchor.isEmpty()) covered.add(anchor + "@" + time);
            if (!wind.isEmpty()) covered.add(wind + "@" + time);
            return careTimes.add(time);
        }
        boolean plan(long time, String id) { return !covered.contains(id + "@" + time); }
        boolean plan(long time,String id,boolean meal) { return meal || plan(time,id); }
    }
    public static class Event {
        public final long alarm;
        public final ZonedDateTime start;
        public final String key;
        Event(ZonedDateTime time, int lead, String key) {
            start = time;
            this.key = key;
            alarm = start.minusMinutes(lead).toInstant().toEpochMilli();
        }
    }

    // "minute" can lie outside its reference day, e.g. a routine before a 00:10 bedtime.
    public static Event next(String id, int minute, String days, String once, int lead,
                             long after, ZoneId zone, Set<String> excluded) {
        return next(id,minute,days,once,lead,after,zone,excluded,java.util.Collections.emptyMap(),0);
    }

    public static Event next(String id, int minute, String days, String once, int lead,
                             long after, ZoneId zone, Set<String> excluded,
                             java.util.Map<LocalDate,Integer> wakes, int fallback) {
        return next(id,minute,days,once,lead,after,zone,excluded,wakes,fallback,null);
    }

    static Event next(String id, int minute, String days, String once, int lead,
                      long after, ZoneId zone, Set<String> excluded,
                      java.util.Map<LocalDate,Integer> wakes, int fallback, SleepGoal goal) {
        if (lead < 0) return null;
        LocalDate from = Instant.ofEpochMilli(after).atZone(zone).toLocalDate()
            .minusDays(goal==null?Math.floorDiv(minute, 1440) + 1:3);
        boolean single = !once.isEmpty();
        for (int i = 0; i < (single ? 1 : 22); i++) {
            LocalDate ref = single ? LocalDate.parse(once) : from.plusDays(i);
            if (!single && !days.contains(String.valueOf(ref.getDayOfWeek().getValue() % 7))) continue;
            int adjusted = minute + wakes.getOrDefault(ref, fallback) - fallback;
            ZonedDateTime time = goal==null?ref.atStartOfDay().plusMinutes(adjusted).atZone(zone)
                :goal.start(ref,minute,zone);
            String key = id + "@" + (goal==null?time.toLocalDate():ref);
            Event event = new Event(time, lead, key);
            if (event.alarm > after && !excluded.contains(key)) return event;
        }
        return null;
    }
}
