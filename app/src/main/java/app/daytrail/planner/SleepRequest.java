package app.daytrail.planner;

import android.app.*;
import android.content.Intent;
import android.content.res.Configuration;
import android.os.Bundle;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** One explicit approval per night. No ongoing access to the planner. */
public final class SleepRequest extends Activity {
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        setResult(RESULT_CANCELED);
        if (!"app.stillwater.diary".equals(getCallingPackage())) { finish(); return; }
        LocalDate day;
        try {
            day=LocalDate.parse(getIntent().getStringExtra("morning"));
        } catch (RuntimeException invalid) { finish(); return; }
        String date=day.format(DateTimeFormatter.ofPattern("EEE, MMM d, uuuu",Locale.US));
        int minutes=SleepDuration.minutes(ReminderReceiver.prefs(this).getString("data",""),day,Clock.systemDefaultZone());
        boolean dark=(getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
        AlertDialog.Builder prompt=new AlertDialog.Builder(this,dark?
            android.R.style.Theme_Material_Dialog_Alert:android.R.style.Theme_Material_Light_Dialog_Alert)
            .setOnCancelListener(dialog->finish());
        if (minutes==0) {
            prompt.setTitle("No sleep estimate for "+date)
                .setMessage("Check the bedtime and wake-up in Dayglow → History → Sleep, then try again. Your diary stays unchanged.")
                .setPositiveButton("Close",(dialog,which)->finish());
        } else {
            String duration=minutes/60+" h "+minutes%60+" min";
            prompt.setTitle("Use "+duration+" in DBT Diary?")
                .setMessage("Dayglow’s estimate for the morning of "+date+". Only this duration will be copied. Your bedtime and wake-up time stay in Dayglow.")
                .setNegativeButton("Cancel",(dialog,which)->finish())
                .setPositiveButton("Use estimate",(dialog,which)->{
                    setResult(RESULT_OK,new Intent().putExtra("minutes",minutes));
                    finish();
                });
        }
        AlertDialog dialog=prompt.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setFilterTouchesWhenObscured(true);
    }
}
