package app.daytrail.planner;

import android.app.job.*;
import android.content.*;
import android.util.Log;

public class WakeJob extends JobService {
    private static final int ID = 405;
    static void configure(Context c, boolean active) {
        JobScheduler scheduler = c.getSystemService(JobScheduler.class);
        try {
            boolean present = scheduler.getPendingJob(ID) != null;
            if (active && !present) {
                scheduler.schedule(new JobInfo.Builder(ID,new ComponentName(c,WakeJob.class))
                    .setPeriodic(15*60*1000L).setPersisted(true).build());
            } else if (!active && present) scheduler.cancel(ID);
        } catch (RuntimeException ex) { Log.w("Dayglow","Background check unavailable",ex); }
    }
    @Override public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            try { ReminderReceiver.refresh(this,null,false); }
            finally { jobFinished(params,false); }
        }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params) { return false; }
}
