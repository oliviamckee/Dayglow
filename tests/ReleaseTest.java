package app.daytrail.planner;

import org.json.*;
import java.io.*;
import java.net.URL;

public class ReleaseTest {
    static void expect(boolean value) {
        if(!value) throw new AssertionError();
    }
    static void invalid(JSONObject fixture) throws Exception {
        try { DayglowRelease.parse(fixture.toString()); throw new AssertionError(); }
        catch(JSONException expected) {}
    }
    static void reject(byte[] data,int expected,String hash) throws Exception {
        try {
            UpdateDownload.copy(new ByteArrayInputStream(data),null,expected,hash,p->{});
            throw new AssertionError("Bad download accepted");
        } catch (IOException | SecurityException expectedFailure) {}
    }
    public static void main(String[] args) throws Exception {
        if(args.length>0 && "--live".equals(args[0])) {
            DayglowRelease live=DayglowRelease.parse(DayglowRelease.fetch());
            System.out.println(live.version+" "+live.download+" newer than 0.11.1="+live.newerThan("0.11.1")+
                " newer than 0.12.3="+live.newerThan("0.12.3")+" newer than 0.12.4="+live.newerThan("0.12.4"));
            expect(live.installable());
            File output=File.createTempFile("tested-release-",".apk",new File("build"));
            try {
                UpdateDownload.download(live,output,p->{});
                System.out.println(output.length()+" bytes verified with release SHA-256 "+live.sha256);
            } finally {output.delete();}
            return;
        }
        String tag="v0.10.0", name="Dayglow-0.10.0.apk";
        String sha="1234567890123456789012345678901234567890";
        String raw="https://raw.githubusercontent.com/oliviamckee/Dayglow/"+sha+"/"+name;
        String asset=DayglowRelease.PAGE+"download/"+tag+"/"+name;
        JSONObject fixture=new JSONObject().put("tag_name",tag).put("html_url",DayglowRelease.PAGE+"tag/"+tag)
            .put("draft",false).put("prerelease",false).put("body","## [Download]("+raw+")");
        DayglowRelease release=DayglowRelease.parse(fixture.toString());
        expect(raw.equals(release.download));
        expect(!release.installable());
        String hash="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        fixture.put("body","[Download]("+raw+")\r\n**SHA-256** \r\n\r\n`"+hash+"`");
        expect(hash.equals(DayglowRelease.parse(fixture.toString()).sha256));
        byte[] abc={97,98,99};
        ByteArrayOutputStream copied=new ByteArrayOutputStream();
        UpdateDownload.copy(new ByteArrayInputStream(abc),copied,3,hash,p->expect(p==100));
        expect(java.util.Arrays.equals(copied.toByteArray(),abc));
        reject(abc,4,hash);
        reject(abc,UpdateDownload.LIMIT+1,hash);
        reject(new byte[0],-1,hash);
        reject(new byte[]{97,98,100},3,hash);
        expect(UpdateDownload.assetHost(new URL("https://release-assets.githubusercontent.com/file")));
        for(String bad:new String[]{"http://objects.githubusercontent.com/file","https://objects.githubusercontent.com.example/",
            "https://other@objects.githubusercontent.com/file","https://objects.githubusercontent.com:8443/file"})
            expect(!UpdateDownload.assetHost(new URL(bad)));
        expect(release.newerThan("0.9.99") && !release.newerThan("0.10.0") && !release.newerThan("1.0.0"));
        for(String bad:new String[]{raw.replace(sha,"main"),raw.replace("oliviamckee","other"),
                raw.replace("0.10","0.11"),raw+"?redirect",raw.replace(".com/",".com.example/")}) {
            fixture.put("body","[Download]("+bad+")");
            expect(DayglowRelease.parse(fixture.toString()).download==null);
        }
        JSONObject file=new JSONObject().put("state","uploaded").put("name",name).put("browser_download_url",asset);
        fixture.put("assets",new JSONArray().put(file));
        expect(asset.equals(DayglowRelease.parse(fixture.toString()).download));
        file.put("digest","sha256:"+hash);
        expect(hash.equals(DayglowRelease.parse(fixture.toString()).sha256));
        file.put("browser_download_url",asset.replace("github.com","example.com"));
        expect(DayglowRelease.parse(fixture.toString()).download==null);
        invalid(fixture.put("draft",true));
        invalid(fixture.put("draft",false).put("prerelease",true));
        invalid(fixture.put("prerelease",false).put("tag_name","v0.9.0"));
        invalid(fixture.put("tag_name","v1.0.0-rc").put("html_url",DayglowRelease.PAGE+"tag/v1.0.0-rc"));
        expect(DayglowRelease.due(1,0,true) && DayglowRelease.due(1,2,true));
        expect(!DayglowRelease.due(86400000,1,true) && DayglowRelease.due(86400001,1,true));
        expect(!DayglowRelease.due(3600000,1,false) && DayglowRelease.due(3600001,1,false));
        System.out.println("Release versions, downloads and retry schedule passed");
    }
}
