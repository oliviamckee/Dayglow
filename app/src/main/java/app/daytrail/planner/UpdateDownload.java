package app.daytrail.planner;

import java.io.*;
import java.net.*;
import java.security.*;
import java.util.function.IntConsumer;
import javax.net.ssl.HttpsURLConnection;

/** Downloads only the release selected by DayglowRelease, never a URL supplied by the WebView. */
final class UpdateDownload {
    static final int LIMIT=32*1024*1024;

    static boolean assetHost(URL url) {
        return "https".equals(url.getProtocol()) && url.getUserInfo()==null && url.getPort()==-1 &&
            ("release-assets.githubusercontent.com".equals(url.getHost()) ||
             "objects.githubusercontent.com".equals(url.getHost()));
    }

    static void download(DayglowRelease release, File target, IntConsumer progress) throws IOException {
        if (!release.installable()) throw new SecurityException("Missing release information");
        URL url=new URL(release.download);
        for (int i=0;i<3;i++) {
            HttpsURLConnection request=(HttpsURLConnection)url.openConnection();
            request.setUseCaches(false);
            request.setConnectTimeout(10000);
            request.setReadTimeout(15000);
            request.setInstanceFollowRedirects(false);
            request.setRequestProperty("Accept-Encoding","identity");
            request.setRequestProperty("User-Agent","Dayglow-Android");
            try {
                int status=request.getResponseCode();
                if (status==301 || status==302 || status==303 || status==307 || status==308) {
                    String location=request.getHeaderField("Location");
                    if (location==null) throw new IOException("No download location");
                    url=new URL(url,location);
                    if (!release.download.startsWith(DayglowRelease.PAGE) || !assetHost(url))
                        throw new SecurityException("Unexpected download location");
                    continue;
                }
                if(status!=200) throw new IOException("Download unavailable");
                try(InputStream in=request.getInputStream();FileOutputStream out=new FileOutputStream(target)) {
                    copy(in,out,request.getContentLengthLong(),release.sha256,progress);
                }
                return;
            } finally { request.disconnect(); }
        }
        throw new IOException("Too many redirects");
    }

    static void copy(InputStream in,OutputStream out,long expected,String hash,IntConsumer progress)
            throws IOException {
        if(expected>LIMIT || expected==0) throw new IOException("Unexpected size");
        MessageDigest digest;
        try { digest=MessageDigest.getInstance("SHA-256"); }
        catch(NoSuchAlgorithmException impossible) { throw new AssertionError(impossible); }
        byte[] buffer=new byte[32768];
        int total=0,last=-5;
        for(int n;(n=in.read(buffer))!=-1;) {
            total+=n;
            if(total>LIMIT) throw new IOException("Update too large");
            digest.update(buffer,0,n);
            if(out!=null) out.write(buffer,0,n);
            if(expected>0) {
                int percent=(int)Math.min(100,100L*total/expected);
                if(percent>=last+5) {last=percent;progress.accept(percent);}
            }
        }
        if(total==0 || (expected>=0 && total!=expected)) throw new IOException("Incomplete update");
        StringBuilder result=new StringBuilder(64);
        for(byte b:digest.digest()) result.append(Integer.toHexString((b&255)+256).substring(1));
        if(!result.toString().equalsIgnoreCase(hash)) throw new SecurityException("Checksum mismatch");
    }
}
