package app.daytrail.planner;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView web;
    private boolean ready;
    private long pendingDismissal;
    private boolean pendingHome;
    private SharedPreferences updates;
    private String installed;
    private long updatedAt;
    private static volatile boolean checking;
    private final SharedPreferences.OnSharedPreferenceChangeListener updateListener = (prefs, key) -> {
        if ("attempt".equals(key)) updateChanged();
    };
    void updateChanged() {
        if (ready) web.evaluateJavascript("updateStatusChanged()",null);
    }
    private void checkUpdates(boolean manual) {
        if (checking || !ready || UpdateInstaller.busy()) return;
        if (!manual && (!updates.getBoolean("automatic",true) ||
                !DayglowRelease.due(System.currentTimeMillis(),updates.getLong("attempt",0),
                    !updates.getBoolean("failed",false)))) return;
        checking=true;
        updateChanged();
        new Thread(() -> {
            SharedPreferences.Editor result=updates.edit();
            try {
                result.putString("release",DayglowRelease.fetch())
                    .putLong("checked",System.currentTimeMillis()).putBoolean("failed",false);
            } catch (Exception unavailable) {
                result.putBoolean("failed",true);
            }
            runOnUiThread(() -> {
                checking=false;
                result.putLong("attempt",System.currentTimeMillis()).apply();
            });
        },"DayglowUpdate").start();
    }
    private DayglowRelease availableUpdate() {
        String raw=updates.getString("release",null);
        if (raw!=null) try {
            DayglowRelease release=DayglowRelease.parse(raw);
            if (release.newerThan(installed)) return release;
        } catch (org.json.JSONException ignored) {}
        return null;
    }
    private final SharedPreferences.OnSharedPreferenceChangeListener careListener = (prefs, key) -> {
        if (ready && CareActions.CHANGED.equals(key)) web.evaluateJavascript("careChecked()", null);
        if (ready && MealActions.LOG.equals(key)) web.evaluateJavascript("mealChanged()", null);
    };
    private void captureShortcut(Intent intent) {
        if (HomeShortcut.ARRIVE.equals(intent.getAction())) {
            intent.setAction(Intent.ACTION_MAIN);
            pendingHome=(intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY)==0;
            return;
        }
        if (!DismissShortcut.ACTION.equals(intent.getAction())) return;
        intent.setAction(Intent.ACTION_MAIN);
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) {
            pendingDismissal = System.currentTimeMillis();
        }
    }
    private final BroadcastReceiver alarmChange = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if ("{}".equals(ReminderReceiver.prefs(context).getString(WakeSync.PREF,"{}"))) return;
            ReminderReceiver.refresh(context,null,false);
            if (ready) web.evaluateJavascript("refreshPlan()", null);
        }
    };
    private static final String ROOT = "https://appassets.androidplatform.net/";
    private static final String HOME = ROOT + "index.html";

    @Override public void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        updates=getSharedPreferences("app_updates",MODE_PRIVATE);
        updates.registerOnSharedPreferenceChangeListener(updateListener);
        try {
            android.content.pm.PackageInfo info=getPackageManager().getPackageInfo(getPackageName(),0);
            installed=info.versionName;
            if (info.lastUpdateTime>info.firstInstallTime) updatedAt=info.lastUpdateTime;
        } catch (android.content.pm.PackageManager.NameNotFoundException impossible) {
            throw new IllegalStateException(impossible);
        }
        if (bundle == null) captureShortcut(getIntent());
        NotificationChannel channel = new NotificationChannel(ReminderReceiver.CHANNEL,
            "Routine reminders", NotificationManager.IMPORTANCE_HIGH);
        ReminderReceiver.manager(this).createNotificationChannel(channel);
        FrameLayout frame = new FrameLayout(this);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets area = insets.getInsets(WindowInsets.Type.systemBars() |
                    WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(area.left, area.top, area.right, area.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web = new WebView(this);
        frame.addView(web);
        setContentView(frame);
        int background=ReminderReceiver.prefs(this).getInt("windowBackground",getColor(R.color.launch_background));
        applyColors(background, ReminderReceiver.prefs(this).getBoolean("darkWindow",false));
        web.setWebChromeClient(new WebChromeClient());
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        web.addJavascriptInterface(new LocalPlan(), "AndroidPlan");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                String url = req.getUrl().toString();
                if (url.startsWith(ROOT)) {
                    String asset = url.substring(ROOT.length());
                    String mime = asset.equals("index.html") ? "text/html" :
                        asset.equals("style.css") ? "text/css" :
                        asset.equals("jakarta.woff2") ? "font/woff2" :
                        asset.matches("(scenes|city|forest|haven)\\.webp") ? "image/webp" :
                        asset.matches("(app|model|art|home|meds|bedtime|themes|reorder)\\.js") ? "application/javascript" : null;
                    if (mime != null) try {
                        return new WebResourceResponse(mime, mime.startsWith("font") || mime.startsWith("image") ? null : "UTF-8",
                            getAssets().open(asset));
                    } catch (java.io.IOException ignored) {}
                }
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
            @Override public void onPageFinished(WebView view, String url) {
                ready = HOME.equals(url);
                deliver();
                checkUpdates(false);
            }
        });
        IntentFilter filter = new IntentFilter(AlarmManager.ACTION_NEXT_ALARM_CLOCK_CHANGED);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(alarmChange, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(alarmChange, filter);
        ReminderReceiver.prefs(this).registerOnSharedPreferenceChangeListener(careListener);
        web.loadUrl(HOME);
    }
    @Override protected void onDestroy() {
        updates.unregisterOnSharedPreferenceChangeListener(updateListener);
        ReminderReceiver.prefs(this).unregisterOnSharedPreferenceChangeListener(careListener);
        unregisterReceiver(alarmChange);
        ready=false;
        super.onDestroy();
    }
    private void deliver() {
        if (!ready) return;
        if (pendingHome) {
            pendingHome=false;
            web.evaluateJavascript("arriveFromShortcut()", result -> {
                if ("true".equals(result)) ReminderReceiver.prefs(this).edit().remove(HomeShortcut.LEFT).apply();
            });
        }
        if (pendingDismissal != 0) {
            long at = pendingDismissal;
            pendingDismissal = 0;
            web.evaluateJavascript("alarmDismissed(" + at + ")", null);
            return;
        }
        Uri data = getIntent().getData();
        if (data != null && "daytrail".equals(data.getScheme())) {
            String key = data.getSchemeSpecificPart();
            getIntent().setData(null);
            web.evaluateJavascript("openReminder(" + JSONObject.quote(key) + ")", null);
        }
    }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        captureShortcut(intent);
        setIntent(intent);
        deliver();
    }
    @Override protected void onResume() {
        super.onResume();
        UpdateInstaller.resume(this);
        ReminderReceiver.refresh(this, null, false);
        if (ready) web.evaluateJavascript("refreshPlan()", null);
        checkUpdates(false);
    }
    @Override protected void onPause() {
        UpdateInstaller.pause(this);
        super.onPause();
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        UpdateInstaller.settingsResult(request);
    }
    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        web.evaluateJavascript("refreshPlan()", null);
    }
    @Override public void onBackPressed() {
        web.evaluateJavascript("goBack()", result -> {
            if (!"true".equals(result)) moveTaskToBack(true);
        });
    }
    private void notifications() {
        Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
        if (intent.resolveActivity(getPackageManager()) != null) startActivity(intent);
        else startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:"+getPackageName())));
    }
    private void applyColors(int background, boolean dark) {
        web.setBackgroundColor(background);
        ((View) web.getParent()).setBackgroundColor(background);
        getWindow().setStatusBarColor(background);
        getWindow().setNavigationBarColor(background);
        View decor=getWindow().getDecorView();
        int flags=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        decor.setSystemUiVisibility((decor.getSystemUiVisibility() & ~flags) | (dark ? 0 : flags));
    }
    @Override public void onConfigurationChanged(android.content.res.Configuration config) {
        super.onConfigurationChanged(config);
        if (ready) web.evaluateJavascript("applyTheme()", null);
    }
    public final class LocalPlan {
        @JavascriptInterface public String updateStatus() {
            DayglowRelease next=availableUpdate();
            try {
                return new JSONObject().put("installed",installed)
                    .put("justUpdated",updatedAt>0 && System.currentTimeMillis()-updatedAt<86400000L
                        && !installed.equals(updates.getString("acknowledged","")))
                    .put("available",next==null?"":next.version)
                    .put("downloadable",next!=null && next.installable())
                    .put("phase",UpdateInstaller.state(MainActivity.this,next))
                    .put("progress",UpdateInstaller.progress())
                    .put("permission",next!=null && getPackageManager().canRequestPackageInstalls())
                    .put("dismissed",updates.getString("dismissed",""))
                    .put("automatic",updates.getBoolean("automatic",true))
                    .put("checking",checking).put("failed",updates.getBoolean("failed",false))
                    .put("checked",updates.getLong("checked",0)).toString();
            } catch (org.json.JSONException impossible) { return "{}"; }
        }
        @JavascriptInterface public void checkUpdates() {
            runOnUiThread(() -> MainActivity.this.checkUpdates(true));
        }
        @JavascriptInterface public void setAutoUpdates(boolean enabled) {
            updates.edit().putBoolean("automatic",enabled).apply();
            runOnUiThread(() -> MainActivity.this.checkUpdates(false));
        }
        @JavascriptInterface public void acknowledgeUpdate() {
            updates.edit().putString("acknowledged",installed).apply();
        }
        @JavascriptInterface public void dismissUpdate(String version) {
            DayglowRelease next=availableUpdate();
            if (next!=null && next.version.equals(version))
                updates.edit().putString("dismissed",version).apply();
        }
        @JavascriptInterface public void installUpdate(String version) {
            runOnUiThread(() -> {
                DayglowRelease next=availableUpdate();
                if(!ready || checking || next==null || !next.version.equals(version)) {
                    updateChanged();
                    return;
                }
                updates.edit().remove("dismissed").apply();
                UpdateInstaller.start(MainActivity.this,next);
            });
        }
        @JavascriptInterface public void openRelease() {
            runOnUiThread(() -> {
                DayglowRelease next=availableUpdate();
                String url=next==null?DayglowRelease.PAGE+"latest":DayglowRelease.PAGE+"tag/v"+next.version;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));
                } catch (ActivityNotFoundException missing) {
                    android.widget.Toast.makeText(MainActivity.this,"No browser available",android.widget.Toast.LENGTH_LONG).show();
                }
            });
        }
        @JavascriptInterface public boolean nightMode() {
            return (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        }
        @JavascriptInterface public void windowColors(String color, boolean dark) {
            if (color==null || !color.matches("#[0-9a-fA-F]{6}")) return;
            int background=android.graphics.Color.parseColor(color);
            ReminderReceiver.prefs(MainActivity.this).edit()
                .putInt("windowBackground",background).putBoolean("darkWindow",dark).apply();
            runOnUiThread(() -> applyColors(background,dark));
        }
        @JavascriptInterface public int bedtimeAccess() { return Bedtime.access(MainActivity.this); }
        @JavascriptInterface public long lastScreenOff(long before) {
            return Bedtime.lastScreenOff(MainActivity.this,before);
        }
        @JavascriptInterface public void usageSettings() {
            runOnUiThread(() -> {
                try { startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)); }
                catch (ActivityNotFoundException | SecurityException e) {
                    web.evaluateJavascript("toast('Find Usage access in Android Settings.')", null);
                }
            });
        }
        @JavascriptInterface public String load() { return ReminderReceiver.prefs(MainActivity.this).getString("data", ""); }
        @JavascriptInterface public String meals() { return ReminderReceiver.prefs(MainActivity.this).getString(MealActions.LOG,"{}"); }
        @JavascriptInterface public boolean setMeal(String key,int minute,int expected) {
            return MealActions.write(MainActivity.this,key,minute,expected);
        }
        @JavascriptInterface public String wake() {
            return ReminderReceiver.prefs(MainActivity.this).getString(WakeSync.PREF, "{}");
        }
        @JavascriptInterface public String checks() {
            try { return CareActions.checks(ReminderReceiver.prefs(MainActivity.this)).toString(); }
            catch (org.json.JSONException e) { return "{}"; }
        }
        @JavascriptInterface public boolean save(String data, String changedCheck) {
            try { CareActions.saveFromApp(MainActivity.this, data, changedCheck); return true; }
            catch (org.json.JSONException | RuntimeException e) { return false; }
        }
        @JavascriptInterface public boolean allowed() { return ReminderReceiver.enabled(MainActivity.this); }
        @JavascriptInterface public boolean precise() { return ReminderReceiver.exact(MainActivity.this); }
        @JavascriptInterface public void permission(boolean settings) {
            runOnUiThread(() -> {
                if (!settings && Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
                else notifications();
            });
        }
        @JavascriptInterface public void timing() {
            if (Build.VERSION.SDK_INT >= 31) runOnUiThread(() -> {
                try { startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName()))); }
                catch (ActivityNotFoundException missing) { notifications(); }
            });
        }
        @JavascriptInterface public void test() {
            ReminderReceiver.notifyUser(MainActivity.this, "test", "Dayglow", "Your reminders are ready.");
        }
    }
}
