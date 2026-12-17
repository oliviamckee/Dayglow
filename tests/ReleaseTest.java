package app.daytrail.planner;

import org.json.*;

public class ReleaseTest {
    static void expect(boolean value) {
        if(!value) throw new AssertionError();
    }
    static void invalid(JSONObject fixture) throws Exception {
        try { DayglowRelease.parse(fixture.toString()); throw new AssertionError(); }
        catch(JSONException expected) {}
    }
    public static void main(String[] args) throws Exception {
        if(args.length>0 && "--live".equals(args[0])) {
            DayglowRelease live=DayglowRelease.parse(DayglowRelease.fetch());
            System.out.println(live.version+" "+live.download+" newer than 0.9.0="+live.newerThan("0.9.0")+
                " newer than 0.10.0="+live.newerThan("0.10.0"));
            expect(live.download!=null);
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
        expect(release.newerThan("0.9.99") && !release.newerThan("0.10.0") && !release.newerThan("1.0.0"));
        for(String bad:new String[]{raw.replace(sha,"main"),raw.replace("oliviamckee","other"),
                raw.replace("0.10","0.11"),raw+"?redirect",raw.replace(".com/",".com.example/")}) {
            fixture.put("body","[Download]("+bad+")");
            expect(DayglowRelease.parse(fixture.toString()).download==null);
        }
        JSONObject file=new JSONObject().put("state","uploaded").put("name",name).put("browser_download_url",asset);
        fixture.put("assets",new JSONArray().put(file));
        expect(asset.equals(DayglowRelease.parse(fixture.toString()).download));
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
