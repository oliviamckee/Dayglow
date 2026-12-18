package app.daytrail.planner;

import java.time.*;
import org.json.*;

/** The same wake-date and elapsed-minute rules as bedtime.js sleepMinutes(). */
final class SleepDuration {
    private static long stamp(LocalDate day,JSONObject value,ZoneId zone) throws JSONException {
        if (!value.isNull("at")) return Math.floorDiv(value.getLong("at"),60000L);
        int minute=value.getInt("minute");
        if (minute<0 || minute>=1440) throw new IllegalArgumentException();
        return Math.floorDiv(day.atTime(minute/60,minute%60).atZone(zone).toEpochSecond(),60L);
    }
    static int minutes(String raw,LocalDate morning,Clock clock) {
        if (morning.isAfter(LocalDate.now(clock))) return 0;
        try {
            JSONObject data=new JSONObject(raw);
            JSONObject bed=data.getJSONObject("bedLog").getJSONObject(morning.toString());
            JSONObject wake=data.getJSONObject("wakeLog").getJSONObject(morning.toString());
            long start=stamp(LocalDate.parse(bed.getString("day")),bed,clock.getZone());
            long end=stamp(morning,wake,clock.getZone());
            long minutes=end-start;
            if (end>clock.millis()/60000 || minutes<=0 || minutes>1440) return 0;
            return (int)minutes;
        } catch (JSONException | RuntimeException invalid) { return 0; }
    }
}
