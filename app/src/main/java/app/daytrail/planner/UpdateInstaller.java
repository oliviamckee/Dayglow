package app.daytrail.planner;

import android.app.PendingIntent;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import java.io.*;
import java.util.Arrays;

/** A user-requested self-update. Only a resumed Dayglow activity may launch system UI. */
public final class UpdateInstaller extends BroadcastReceiver {
    private static final Handler MAIN=new Handler(Looper.getMainLooper());
    private static final int SETTINGS=561;
    private static final String SESSION="app.daytrail.planner.UPDATE_SESSION";
    private static MainActivity foreground;
    private static volatile String phase="";
    private static volatile int percent;
    private static volatile String version="";
    private static int sessionId=-1;
    private static DayglowRelease waiting;
    private static boolean returned;
    private static Intent confirmation;

    private static File directory(Context context) {
        return new File(context.getCacheDir(),"dayglow-updates");
    }
    private static File apk(Context context,DayglowRelease release) {
        return new File(directory(context),release.sha256+".apk");
    }
    static String state(Context context,DayglowRelease release) {
        if(release==null || !release.installable()) return "";
        if(version.equals(release.version) && !phase.isEmpty()) return phase;
        return apk(context,release).isFile()?"ready":"";
    }
    static int progress() { return percent; }
    static boolean busy() {
        return "downloading".equals(phase) || "verifying".equals(phase) ||
            "settings".equals(phase) || "preparing".equals(phase) || "confirm".equals(phase);
    }
    private static void display(String next) {
        phase=next;
        if(foreground!=null) foreground.updateChanged();
    }
    static void resume(MainActivity activity) {
        foreground=activity;
        if(returned && waiting!=null) {
            DayglowRelease release=waiting;
            returned=false;
            waiting=null;
            if(!activity.getPackageManager().canRequestPackageInstalls()) display("permission");
            else {
                phase="";
                start(activity,release);
            }
        } else if(confirmation!=null) launchConfirmation();
        else {
            // Some installers close without reporting cancellation. Let the user retry.
            if("confirm".equals(phase)) {
                final int prior=sessionId;
                MAIN.postDelayed(() -> {
                    if(sessionId==prior && foreground!=null && "confirm".equals(phase)) {
                        reset();display("ready");
                    }
                },5000);
            }
            activity.updateChanged();
        }
    }
    static void pause(MainActivity activity) {
        if(foreground==activity) foreground=null;
    }
    static void settingsResult(int request) {
        if(request==SETTINGS && waiting!=null) returned=true;
    }
    static void clearCache(Context context) {
        File[] files=directory(context).listFiles();
        if(files!=null) for(File file:files) file.delete();
    }
    static void start(MainActivity activity,DayglowRelease release) {
        if(activity!=foreground || busy() || release==null || !release.installable()) return;
        Context context=activity.getApplicationContext();
        version=release.version;
        percent=-1;
        File file=apk(context,release);
        display(file.isFile()?"verifying":"downloading");
        new Thread(() -> {
            File dir=directory(context),temp=new File(dir,"partial");
            try {
                if(!dir.isDirectory() && !dir.mkdirs()) throw new IOException();
                File[] old=dir.listFiles();
                if(old!=null) for(File f:old) if(!f.equals(file)) f.delete();
                if(file.isFile()) {
                    try(InputStream in=new FileInputStream(file)) {
                        UpdateDownload.copy(in,null,file.length(),release.sha256,p -> {});
                    }
                } else {
                    UpdateDownload.download(release,temp,p -> MAIN.post(() -> {
                        percent=p;display("downloading");
                    }));
                    MAIN.post(() -> display("verifying"));
                    if(!temp.renameTo(file)) throw new IOException();
                }
                verifyPackage(context,release,file);
                MAIN.post(() -> requestInstall(context,release,file));
            } catch(SecurityException invalid) {
                file.delete();
                MAIN.post(() -> display("invalid"));
            } catch(Exception failed) {
                file.delete();
                MAIN.post(() -> display("failed"));
            } finally { temp.delete(); }
        },"DayglowDownload").start();
    }

    private static Signature[] signers(PackageInfo info) {
        return Build.VERSION.SDK_INT>=28 ?
            (info.signingInfo==null?null:info.signingInfo.getApkContentsSigners()):info.signatures;
    }
    private static long code(PackageInfo info) {
        return Build.VERSION.SDK_INT>=28?info.getLongVersionCode():info.versionCode;
    }
    private static void verifyPackage(Context context,DayglowRelease release,File file)
            throws PackageManager.NameNotFoundException {
        PackageManager pm=context.getPackageManager();
        int flags=Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
        PackageInfo current=pm.getPackageInfo(context.getPackageName(),flags);
        PackageInfo update=pm.getPackageArchiveInfo(file.getAbsolutePath(),flags);
        Signature[] trusted=signers(current);
        if(update==null || !current.packageName.equals(update.packageName) ||
           !release.version.equals(update.versionName) || !release.newerThan(current.versionName) ||
           code(update)<=code(current) || trusted==null || trusted.length==0 ||
           !Arrays.equals(trusted,signers(update))) throw new SecurityException("Not a Dayglow update");
    }
    private static void requestInstall(Context context,DayglowRelease release,File file) {
        if(foreground==null) {display("ready");return;}
        if(!context.getPackageManager().canRequestPackageInstalls()) {
            waiting=release;
            display("settings");
            try {
                foreground.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:"+context.getPackageName())),SETTINGS);
            } catch(RuntimeException missing) {
                waiting=null;
                display("permission");
            }
            return;
        }
        display("preparing");
        new Thread(() -> stage(context,file),"DayglowInstall").start();
    }
    private static void stage(Context context,File file) {
        PackageInstaller installer=context.getPackageManager().getPackageInstaller();
        int id=-1;
        try {
            // Only this updater creates sessions. Clear any interrupted before commit.
            for(PackageInstaller.SessionInfo prior:installer.getMySessions())
                if(!prior.isSealed()) abandon(installer,prior.getSessionId());
            PackageInstaller.SessionParams params=new PackageInstaller.SessionParams(
                PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(context.getPackageName());
            params.setSize(file.length());
            if(Build.VERSION.SDK_INT>=31)
                params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
            id=installer.createSession(params);
            try(PackageInstaller.Session session=installer.openSession(id)) {
                try(InputStream in=new FileInputStream(file);
                    OutputStream out=session.openWrite("base.apk",0,file.length())) {
                    byte[] buffer=new byte[32768];
                    for(int n;(n=in.read(buffer))!=-1;) out.write(buffer,0,n);
                    session.fsync(out);
                }
                int flags=PendingIntent.FLAG_UPDATE_CURRENT;
                if(Build.VERSION.SDK_INT>=31) flags|=PendingIntent.FLAG_MUTABLE;
                PendingIntent callback=PendingIntent.getBroadcast(context,id,
                    new Intent(context,UpdateInstaller.class).putExtra(SESSION,id),flags);
                final int committed=id;
                MAIN.post(() -> {
                    sessionId=committed;
                    MAIN.postDelayed(() -> {
                        if(sessionId==committed && "preparing".equals(phase)) {
                            reset();abandon(installer,committed);display("installFailed");
                        }
                    },60000);
                });
                session.commit(callback.getIntentSender());
            }
        } catch(Exception failed) {
            if(id!=-1) abandon(installer,id);
            MAIN.post(() -> {reset();display("installFailed");});
        }
    }
    private static void abandon(PackageInstaller installer,int id) {
        try { installer.abandonSession(id); } catch(RuntimeException ignored) {}
    }
    private static void reset() {
        sessionId=-1;
        confirmation=null;
    }
    private static void launchConfirmation() {
        if(foreground==null || confirmation==null) return;
        Intent intent=confirmation;
        confirmation=null;
        try { foreground.startActivity(intent); }
        catch(RuntimeException unavailable) {
            abandon(foreground.getPackageManager().getPackageInstaller(),sessionId);
            reset();display("installFailed");
        }
    }
    @Override public void onReceive(Context context,Intent intent) {
        if(sessionId<0 || intent.getIntExtra(SESSION,-1)!=sessionId) return;
        int status=intent.getIntExtra(PackageInstaller.EXTRA_STATUS,PackageInstaller.STATUS_FAILURE);
        if(status==PackageInstaller.STATUS_PENDING_USER_ACTION) {
            confirmation=intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if(confirmation!=null) {
                display("confirm");
                launchConfirmation();
                return;
            }
        }
        reset();
        if(status==PackageInstaller.STATUS_SUCCESS) display("");
        else if(status==PackageInstaller.STATUS_FAILURE_ABORTED) display("ready");
        else if(status==PackageInstaller.STATUS_FAILURE_BLOCKED) display("blocked");
        else if(status==PackageInstaller.STATUS_FAILURE_STORAGE) display("storage");
        else display("installFailed");
    }
}
