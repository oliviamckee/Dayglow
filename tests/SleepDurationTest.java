package app.daytrail.planner;
import java.time.*;
import org.json.*;

public class SleepDurationTest {
    static final Clock clock=Clock.fixed(Instant.parse("2026-12-17T14:00:00Z"), ZoneId.of("America/Chicago"));
    static void check(int expected,String day,String bed,String wake) throws Exception {
        String sample=new JSONObject().put("bedLog",new JSONObject().put(day,new JSONObject(bed)))
            .put("wakeLog",new JSONObject().put(day,new JSONObject(wake))).toString();
        int result=SleepDuration.minutes(sample,LocalDate.parse(day),clock);
        if(result!=expected) throw new AssertionError(day+" expected "+expected+", got "+result);
        if(SleepDuration.minutes(sample,LocalDate.parse(day).minusDays(1),clock)!=0)throw new AssertionError("wrong date");
    }
    public static void main(String[] args) throws Exception {
        check(450,"2026-12-14","{day:'2026-12-13',minute:1410}","{minute:420}");
        check(435,"2026-12-15","{day:'2026-12-15',minute:15}","{minute:450}");
        check(435,"2026-12-16","{day:'2026-12-16',at:1797372000000}","{at:1797398100000}");
        check(420,"2026-03-08","{day:'2026-03-07',minute:1380}","{minute:420}");
        check(540,"2026-11-01","{day:'2026-10-31',minute:1380}","{minute:420}");
        check(0,"2026-12-17","{day:'2026-12-16',minute:1380}","{minute:490}");
        check(0,"2026-12-16","{day:'2026-12-16',minute:450}","{minute:420}");
        check(0,"2026-12-16","{}","{minute:420}");
        check(0,"2026-12-16","{day:'2026-12-15',minute:1380}","{}");
        System.out.println("Sleep requests checked");
    }
}
