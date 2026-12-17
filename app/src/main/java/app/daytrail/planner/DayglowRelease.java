package app.daytrail.planner;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.regex.*;
import org.json.*;

/** Only the official repository can supply a stable Dayglow release. */
final class DayglowRelease {
    static final String REPO="oliviamckee/Dayglow";
    static final String PAGE="https://github.com/"+REPO+"/releases/";
    static final String API="https://api.github.com/repos/"+REPO+"/releases/latest";
    private static final String NUMBER="(0|[1-9][0-9]{0,7})";
    private static final Pattern VERSION=Pattern.compile(NUMBER+"\\."+NUMBER+"\\."+NUMBER);
    private static final Pattern RAW=Pattern.compile("\\(https://raw\\.githubusercontent\\.com/"+REPO+
        "/([a-f0-9]{40})/Dayglow-([0-9.]+)\\.apk\\)");
    final String version;
    final String download;
    final String sha256;
    private static final Pattern HASH=Pattern.compile("(?i)sha-256[ *:`\\r\\n]+([0-9a-f]{64})(?![0-9a-f])");

    private DayglowRelease(String version,String download,String hash) {
        this.version=version;
        this.download=download;
        this.sha256=hash;
    }
    boolean installable() { return download!=null && sha256!=null; }
    boolean newerThan(String installed) {
        Matcher a=VERSION.matcher(version), b=VERSION.matcher(installed);
        if(!a.matches() || !b.matches()) return false;
        for(int i=1;i<=3;i++) {
            int latest=Integer.parseInt(a.group(i)), current=Integer.parseInt(b.group(i));
            if(latest!=current) return latest>current;
        }
        return false;
    }
    static boolean due(long now,long lastAttempt,boolean success) {
        return lastAttempt<=0 || now<lastAttempt || now-lastAttempt>=(success?86400000L:3600000L);
    }
    static DayglowRelease parse(String json) throws JSONException {
        JSONObject release=new JSONObject(json);
        String tag=release.getString("tag_name");
        if(release.getBoolean("draft") || release.getBoolean("prerelease") ||
           !tag.startsWith("v") || !VERSION.matcher(tag.substring(1)).matches() ||
           !(PAGE+"tag/"+tag).equals(release.getString("html_url")))
            throw new JSONException("Invalid stable release");
        String version=tag.substring(1);
        String name="Dayglow-"+version+".apk";
        Matcher digest=HASH.matcher(release.optString("body"));
        String hash=digest.find()?digest.group(1):null;
        String asset=PAGE+"download/"+tag+"/"+name;
        JSONArray files=release.optJSONArray("assets");
        for(int i=0;files!=null && i<files.length();i++) {
            JSONObject f=files.getJSONObject(i);
            if(name.equals(f.optString("name")) && "uploaded".equals(f.optString("state")) &&
               asset.equals(f.optString("browser_download_url"))) {
                String value=f.optString("digest");
                if(value.matches("sha256:[A-Fa-f0-9]{64}")) hash=value.substring(7);
                return new DayglowRelease(version,asset,hash);
            }
        }
        // The release can instead link a file pinned to a specific commit on the downloads branch.
        Matcher link=RAW.matcher(release.optString("body"));
        while(link.find()) if(version.equals(link.group(2)))
            return new DayglowRelease(version,"https://raw.githubusercontent.com/"+REPO+"/"+link.group(1)+"/"+name,hash);
        return new DayglowRelease(version,null,null);
    }
    static String fetch() throws IOException,JSONException {
        HttpURLConnection request=(HttpURLConnection)new URL(API).openConnection();
        request.setConnectTimeout(8000);
        request.setReadTimeout(10000);
        request.setUseCaches(false);
        request.setInstanceFollowRedirects(false);
        request.setRequestProperty("Accept","application/vnd.github+json");
        request.setRequestProperty("User-Agent","Dayglow-Android");
        try {
            if(request.getResponseCode()!=200) throw new IOException("Release unavailable");
            try(InputStream in=request.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()) {
                byte[] buffer=new byte[4096];
                for(int n;(n=in.read(buffer))!=-1;) {
                    if(out.size()+n>262144) throw new IOException("Release too large");
                    out.write(buffer,0,n);
                }
                JSONObject response=new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
                DayglowRelease checked=parse(response.toString());
                // Cache only the validated fields, never the release notes.
                response.put("body",checked.download==null?"":"("+checked.download+")"+
                    (checked.sha256==null?"":"\nSHA-256 "+checked.sha256));
                JSONObject cache=new JSONObject();
                for(String field:new String[]{"tag_name","draft","prerelease","html_url","body"})
                    cache.put(field,response.get(field));
                if(checked.download!=null && checked.download.startsWith(PAGE))
                    cache.put("assets",response.get("assets"));
                return cache.toString();
            }
        } finally { request.disconnect(); }
    }
}
