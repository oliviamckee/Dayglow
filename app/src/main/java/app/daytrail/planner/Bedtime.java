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

    // Keep only the current stretch of inactivity, never the event history.
    static final class Night {
        private static final long MINUTE=60000L, MIN_REST=90*MINUTE;
        private final long cutoff;
        private long start, off, lastOn, quiet;

        Night(long cutoff) { this.cutoff=cutoff; }

        void event(int type,long when) {
            if (when<cutoff-WINDOW || when>=cutoff) return;
            if (type==UsageEvents.Event.SCREEN_INTERACTIVE && off!=0) {
                quiet+=when-off;
                lastOn=when;
                off=0;
            } else if (type==UsageEvents.Event.SCREEN_NON_INTERACTIVE && off==0) {
                // Bridge brief phone checks after a stretch of rest. Don't combine
                // ordinary evening use or a long awake period into a single night.
                if (quiet<30*MINUTE || when-lastOn>10*MINUTE) {
                    start=when;
                    quiet=0;
                }
                off=when;
            }
        }

        long estimate() {
            long end=off==0?lastOn:cutoff;
            long total=quiet+(off==0?0:cutoff-off);
            return total>=MIN_REST && cutoff-end<=MIN_REST ? start : 0;
        }
    }

    // Never inspect package names. Only the resulting timestamp crosses into the app.
    static long lastScreenOff(Context c, long cutoff) {
        long now=System.currentTimeMillis();
        if (cutoff>now || cutoff<now-48L*3600000 || access(c)!=1) return 0;
        try {
            UsageStatsManager manager=c.getSystemService(UsageStatsManager.class);
            UsageEvents events=Build.VERSION.SDK_INT>=35
                ? manager.queryEvents(new UsageEventsQuery.Builder(cutoff-WINDOW,cutoff)
                    .setEventTypes(UsageEvents.Event.SCREEN_NON_INTERACTIVE,UsageEvents.Event.SCREEN_INTERACTIVE).build())
                : manager.queryEvents(cutoff-WINDOW,cutoff);
            if (events==null) return 0;
            UsageEvents.Event e=new UsageEvents.Event();
            Night night=new Night(cutoff);
            while (events.getNextEvent(e))
                night.event(e.getEventType(),e.getTimeStamp());
            return night.estimate();
        } catch (RuntimeException e) { return 0; }
    }
}
