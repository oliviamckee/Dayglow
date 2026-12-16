package app.daytrail.planner;

import java.time.*;
import java.util.*;

final class WakeWindow {
    final Map<LocalDate,Integer> times = new HashMap<>();
    String status;

    // Keep the first wake time after it has sounded. A snooze or another alarm
    // later that day should not move a routine already in progress.
    WakeWindow(long now, long alarm, ZoneId zone, int min, int max, String days, String once,
               Map<LocalDate,Integer> previous) {
        LocalDate today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate();
        for (Map.Entry<LocalDate,Integer> entry : previous.entrySet()) {
            LocalDate date = entry.getKey();
            int time = entry.getValue();
            if (date.isBefore(today.minusDays(1)) || date.isAfter(today)) continue;
            if (date.atStartOfDay().plusMinutes(time).atZone(zone).toInstant().toEpochMilli() <= now
                && matches(time, min, max)) times.put(date,time);
        }
        if (alarm <= now) { status="none"; return; }
        ZonedDateTime next = Instant.ofEpochMilli(alarm).atZone(zone);
        LocalDate date = next.toLocalDate();
        int time = next.toLocalTime().toSecondOfDay()/60;
        if (!matches(time,min,max)) { status="outside"; return; }
        if (once.isEmpty() ? !days.contains(String.valueOf(date.getDayOfWeek().getValue()%7))
                           : !date.toString().equals(once)) { status="day"; return; }
        if (times.containsKey(date)) { status="fixed"; return; }
        times.put(date,time);
        status="matched";
    }

    static boolean matches(int time, int min, int max) {
        return min<=max ? time>=min && time<=max : time>=min || time<=max;
    }
}
