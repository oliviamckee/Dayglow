package app.daytrail.planner;

import android.app.AppOpsManager;
import android.app.usage.*;
import android.content.Context;
import android.os.Build;
import android.os.Process;

final class Bedtime {
    static final long WINDOW = 16L * 3600000;

    static int access(Context c) {
        if (Build.VERSION.SDK_INT < 28) return -1;
        try {
            AppOpsManager manager=c.getSystemService(AppOpsManager.class);
            String op=AppOpsManager.OPSTR_GET_USAGE_STATS;
            int mode=Build.VERSION.SDK_INT >= 29
                ? manager.unsafeCheckOpNoThrow(op,Process.myUid(),c.getPackageName())
                : manager.checkOpNoThrow(op,Process.myUid(),c.getPackageName());
            return mode==AppOpsManager.MODE_ALLOWED?1:0;
        } catch (RuntimeException e) { return 0; }
    }

    static long consider(long best, int type, long when, long cutoff) {
        return type==UsageEvents.Event.SCREEN_NON_INTERACTIVE && when>=cutoff-WINDOW &&
            when<cutoff && when>best ? when : best;
    }

    // Never inspect package names. Only the resulting timestamp crosses into the app.
    static long lastScreenOff(Context c, long cutoff) {
        long now=System.currentTimeMillis();
        if (cutoff>now || cutoff<now-48L*3600000 || access(c)!=1) return 0;
        try {
            UsageStatsManager manager=c.getSystemService(UsageStatsManager.class);
            UsageEvents events=Build.VERSION.SDK_INT>=35
                ? manager.queryEvents(new UsageEventsQuery.Builder(cutoff-WINDOW,cutoff)
                    .setEventTypes(UsageEvents.Event.SCREEN_NON_INTERACTIVE).build())
                : manager.queryEvents(cutoff-WINDOW,cutoff);
            if (events==null) return 0;
            UsageEvents.Event e=new UsageEvents.Event();
            long best=0;
            while (events.getNextEvent(e))
                best=consider(best,e.getEventType(),e.getTimeStamp(),cutoff);
            return best;
        } catch (RuntimeException e) { return 0; }
    }
}
