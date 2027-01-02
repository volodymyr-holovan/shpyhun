package com.volodymyrholovan.shpyhun;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/**
 * Updates from the project's GitHub releases.
 * - check: reads the latest release (public API, no account, nothing about the user is sent).
 * - download: fetches the APK into the app cache, only from this repository's release assets.
 * - install: verifies package name, newer version and the same signing key, then opens the
 *   system installer (Android always asks the user to confirm a sideloaded update).
 */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    /** The only repository this app updates from. */
    static final String REPO = "volodymyr-holovan/shpyhun";
    private static final String API = "https://api.github.com/repos/" + REPO + "/releases/latest";
    /** The same answer without the API: GitHub redirects this page to the newest release's own page. */
    private static final String LATEST = "https://github.com/" + REPO + "/releases/latest";
    private static final java.util.regex.Pattern LATEST_TAG = java.util.regex.Pattern.compile("https://github\\.com/" + java.util.regex.Pattern.quote(REPO) + "/releases/tag/(v\\d{1,4}\\.\\d{1,4}\\.\\d{1,4})");
    /** The list of all releases, test versions among them, without the API and its limit. */
    private static final String FEED = "https://github.com/" + REPO + "/releases.atom";
    private static final java.util.regex.Pattern TEST_TAG = java.util.regex.Pattern.compile("/" + java.util.regex.Pattern.quote(REPO) + "/releases/tag/test-(\\d{1,4})\\.(\\d{1,4})\\.(\\d{1,4})\"");
    private static final long MAX_APK_BYTES = 60L * 1024 * 1024;
    private static final String UA = "Shpyhun-Android-Updater";

    private volatile boolean downloading = false;

    /** Owner/repo/tag/file characters GitHub allows; nothing that could form "..", "%" or a query. */
    private static final java.util.regex.Pattern SEGMENT = java.util.regex.Pattern.compile("[A-Za-z0-9._-]{1,200}");

    /**
     * True only for https://github.com/<owner>/<repo>/releases/download/<tag>/<file>.apk of THIS repository,
     * checked on the parsed, normalised URI (a plain prefix test would let "../" walk to another repository).
     */
    static boolean isOwnAsset(String url) {
        try {
            URI u = new URI(url);
            if (!"https".equals(u.getScheme()) || !"github.com".equals(u.getHost()) || u.getPort() != -1) return false;
            if (u.getRawQuery() != null || u.getRawFragment() != null || u.getRawUserInfo() != null) return false;
            String raw = u.getRawPath();
            if (raw == null || raw.contains("%") || raw.contains("//")) return false;
            String[] p = raw.split("/");
            // "", owner, repo, "releases", "download", tag, file
            if (p.length != 7 || !p[0].isEmpty()) return false;
            String[] repo = REPO.split("/");
            if (!p[1].equals(repo[0]) || !p[2].equals(repo[1]) || !"releases".equals(p[3]) || !"download".equals(p[4])) return false;
            for (int i = 5; i < 7; i++) {
                if (!SEGMENT.matcher(p[i]).matches() || p[i].equals(".") || p[i].equals("..")) return false;
            }
            return p[6].endsWith(".apk");
        } catch (Exception e) {
            return false;
        }
    }

    /** Hosts GitHub serves release assets from (after its redirect). */
    private static boolean isDownloadHost(String host) {
        return "github.com".equals(host) || "objects.githubusercontent.com".equals(host) || "release-assets.githubusercontent.com".equals(host);
    }

    private File apkFile() {
        File dir = new File(getContext().getCacheDir(), "updates");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        return new File(dir, "update.apk");
    }

    private PackageInfo self() throws PackageManager.NameNotFoundException {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
    }

    @SuppressWarnings("deprecation")
    private static long codeOf(PackageInfo p) {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? p.getLongVersionCode() : p.versionCode;
    }

    @PluginMethod
    public void current(PluginCall call) {
        try {
            PackageInfo p = self();
            JSObject r = new JSObject();
            r.put("version", p.versionName);
            r.put("code", codeOf(p));
            call.resolve(r);
        } catch (Exception e) {
            call.reject("no package info");
        }
    }

    /** The release a «latest» redirect leads to, or null. The file's name is the release script's (scripts/android-release.sh). */
    static JSObject fromRedirect(String location) {
        java.util.regex.Matcher m = location == null ? null : LATEST_TAG.matcher(location);
        if (m == null || !m.matches()) return null;
        String tag = m.group(1);
        String url = "https://github.com/" + REPO + "/releases/download/" + tag + "/Shpyhun-" + tag.substring(1) + ".apk";
        if (!isOwnAsset(url)) return null;
        JSObject r = new JSObject();
        r.put("status", "ok");
        r.put("tag", tag);
        r.put("notes", "");
        r.put("apkUrl", url);
        r.put("apkSize", 0);
        return r;
    }

    /**
     * GitHub's API answers 60 questions an hour per address, and a mobile operator puts thousands of phones
     * behind one: there the API refuses most of them. The redirect of the releases page has no such limit.
     */
    private JSObject latestByRedirect() {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(LATEST).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setRequestMethod("HEAD");
            c.setConnectTimeout(10_000);
            c.setReadTimeout(15_000);
            c.setRequestProperty("User-Agent", UA);
            int code = c.getResponseCode();
            return code >= 300 && code < 400 ? fromRedirect(c.getHeaderField("Location")) : null;
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** The newest test version in the feed (tags test-x.y.z, scripts/android-release.sh), or { status: "none" }. */
    static JSObject testRelease(String feed) {
        java.util.regex.Matcher m = TEST_TAG.matcher(feed);
        long best = -1;
        String version = null;
        while (m.find()) {
            long code = Long.parseLong(m.group(1)) * 100_000_000L + Long.parseLong(m.group(2)) * 10_000L + Long.parseLong(m.group(3));
            if (code <= best) continue;
            best = code;
            version = m.group(1) + "." + m.group(2) + "." + m.group(3);
        }
        JSObject r = new JSObject();
        String url = "https://github.com/" + REPO + "/releases/download/test-" + version + "/Shpyhun-" + version + ".apk";
        if (version == null || !isOwnAsset(url)) {
            r.put("status", "none");
            return r;
        }
        r.put("status", "ok");
        r.put("tag", "test-" + version);
        r.put("notes", "");
        r.put("apkUrl", url);
        r.put("apkSize", 0);
        return r;
    }

    private void checkTest(PluginCall call) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(FEED).openConnection();
            c.setConnectTimeout(10_000);
            c.setReadTimeout(15_000);
            c.setRequestProperty("User-Agent", UA);
            int code = c.getResponseCode();
            if (code != 200) {
                call.reject("http " + code);
                return;
            }
            try (InputStream in = c.getInputStream()) {
                call.resolve(testRelease(readAll(in, 2_000_000)));
            }
        } catch (Exception e) {
            call.reject("offline");
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Latest release: { tag, name, notes, apkUrl, apkSize } or { status: "none" }. `test`: the newest test version instead. */
    @PluginMethod
    public void check(PluginCall call) {
        if (Boolean.TRUE.equals(call.getBoolean("test", false))) {
            new Thread(() -> checkTest(call), "update-check-test").start();
            return;
        }
        // A thread of its own: the plugins' shared one must not wait up to 50 s for a slow network.
        new Thread(() -> {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(API).openConnection();
                c.setConnectTimeout(10_000);
                c.setReadTimeout(15_000);
                c.setRequestProperty("Accept", "application/vnd.github+json");
                c.setRequestProperty("User-Agent", UA);
                int code = c.getResponseCode();
                if (code == 404) {
                    JSObject r = new JSObject();
                    r.put("status", "none");
                    call.resolve(r);
                    return;
                }
                if (code != 200) {
                    JSObject r = latestByRedirect();
                    if (r != null) call.resolve(r);
                    else call.reject("http " + code);
                    return;
                }
                String body;
                try (InputStream in = c.getInputStream()) {
                    body = readAll(in, 2_000_000);
                }
                JSONObject rel = new JSONObject(body);
                if (rel.optBoolean("draft") || rel.optBoolean("prerelease")) {
                    JSObject r = new JSObject();
                    r.put("status", "none");
                    call.resolve(r);
                    return;
                }
                JSObject r = new JSObject();
                r.put("status", "ok");
                r.put("tag", rel.optString("tag_name", ""));
                r.put("name", rel.optString("name", ""));
                String notes = rel.optString("body", "");
                r.put("notes", notes.length() > 4000 ? notes.substring(0, 4000) : notes);
                JSONArray assets = rel.optJSONArray("assets");
                if (assets != null) {
                    for (int i = 0; i < assets.length(); i++) {
                        JSONObject a = assets.getJSONObject(i);
                        String url = a.optString("browser_download_url", "");
                        if (a.optString("name", "").endsWith(".apk") && isOwnAsset(url)) {
                            r.put("apkUrl", url);
                            r.put("apkSize", a.optLong("size", 0));
                            break;
                        }
                    }
                }
                call.resolve(r);
            } catch (Exception e) {
                JSObject r = latestByRedirect();
                if (r != null) call.resolve(r);
                else call.reject("offline");
            } finally {
                if (c != null) c.disconnect();
            }
        }, "update-check").start();
    }

    private static String readAll(InputStream in, int max) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) != -1) {
            out.write(buf, 0, n);
            if (out.size() > max) throw new Exception("too big");
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    /** Download the APK (progress events "progress": {loaded, total}). Resolves { status: "ready" | "failed" | "busy" }. */
    @PluginMethod
    public void download(PluginCall call) {
        final String url = call.getString("url", "");
        if (!isOwnAsset(url)) {
            call.reject("not an asset of " + REPO);
            return;
        }
        if (downloading) {
            JSObject r = new JSObject();
            r.put("status", "busy");
            call.resolve(r);
            return;
        }
        downloading = true;
        new Thread(() -> {
            File out = apkFile();
            File part = new File(out.getPath() + ".part");
            JSObject r = new JSObject();
            try {
                URL u = new URL(url);
                HttpURLConnection c = null;
                // Follow GitHub's redirect to its download host by hand, HTTPS only.
                for (int hop = 0; hop < 5; hop++) {
                    c = (HttpURLConnection) u.openConnection();
                    c.setInstanceFollowRedirects(false);
                    c.setConnectTimeout(15_000);
                    c.setReadTimeout(30_000);
                    c.setRequestProperty("User-Agent", UA);
                    int code = c.getResponseCode();
                    if (code >= 300 && code < 400) {
                        String loc = c.getHeaderField("Location");
                        c.disconnect();
                        if (loc == null) throw new Exception("redirect without location");
                        u = new URL(u, loc);
                        if (!"https".equals(u.getProtocol()) || !isDownloadHost(u.getHost())) throw new Exception("unexpected redirect");
                        c = null;
                        continue;
                    }
                    if (code != 200) throw new Exception("http " + code);
                    break;
                }
                // Still redirecting after the last hop: give up instead of saving a redirect page.
                if (c == null) throw new Exception("too many redirects");
                long total = c.getContentLengthLong();
                if (total > MAX_APK_BYTES) throw new Exception("too big");
                long loaded = 0;
                long lastEvent = 0;
                try (InputStream in = c.getInputStream(); FileOutputStream fo = new FileOutputStream(part)) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        fo.write(buf, 0, n);
                        loaded += n;
                        if (loaded > MAX_APK_BYTES) throw new Exception("too big");
                        long now = System.currentTimeMillis();
                        if (now - lastEvent > 150) {
                            lastEvent = now;
                            JSObject p = new JSObject();
                            p.put("loaded", loaded);
                            p.put("total", total);
                            notifyListeners("progress", p);
                        }
                    }
                    fo.getFD().sync();
                } finally {
                    c.disconnect();
                }
                if (total > 0 && loaded != total) throw new Exception("incomplete");
                //noinspection ResultOfMethodCallIgnored
                out.delete();
                if (!part.renameTo(out)) throw new Exception("rename");
                r.put("status", "ready");
            } catch (Exception e) {
                //noinspection ResultOfMethodCallIgnored
                part.delete();
                r.put("status", "failed");
                r.put("reason", String.valueOf(e.getMessage()));
            } finally {
                downloading = false;
            }
            call.resolve(r);
        }).start();
    }

    @SuppressWarnings("deprecation")
    private Signature[] signaturesOf(PackageInfo p) {
        if (p == null) return null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            if (p.signingInfo == null) return null;
            return p.signingInfo.hasMultipleSigners() ? p.signingInfo.getApkContentsSigners() : p.signingInfo.getSigningCertificateHistory();
        }
        return p.signatures;
    }

    /**
     * Verify the downloaded APK and hand it to the system installer.
     * Resolves { status: "installing" | "permission" | "invalid" | "missing" }.
     */
    @PluginMethod
    @SuppressWarnings("deprecation")
    public void install(PluginCall call) {
        File f = apkFile();
        JSObject r = new JSObject();
        if (!f.isFile()) {
            r.put("status", "missing");
            call.resolve(r);
            return;
        }
        try {
            PackageManager pm = getContext().getPackageManager();
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
            PackageInfo apk = pm.getPackageArchiveInfo(f.getPath(), flags);
            PackageInfo mine = pm.getPackageInfo(getContext().getPackageName(), flags);
            boolean ok = apk != null && getContext().getPackageName().equals(apk.packageName) && codeOf(apk) > codeOf(mine);
            Signature[] a = signaturesOf(apk);
            Signature[] b = signaturesOf(mine);
            // Fail closed: the archive's certificates must be readable and every one of them must be ours.
            // (The installer enforces the same-key rule too; this gives a clear message instead of a failed install.)
            ok = ok && a != null && a.length > 0 && b != null && b.length > 0 && Arrays.asList(b).containsAll(Arrays.asList(a));
            if (!ok) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
                r.put("status", "invalid");
                call.resolve(r);
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !pm.canRequestPackageInstalls()) {
                if (!Boolean.TRUE.equals(call.getBoolean("ask", true))) {
                    r.put("status", "permission");
                    call.resolve(r);
                    return;
                }
                Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
                s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(s);
                r.put("status", "permission");
                call.resolve(r);
                return;
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            r.put("status", "installing");
            call.resolve(r);
        } catch (Exception e) {
            r.put("status", "invalid");
            call.resolve(r);
        }
    }

    /** Remove a downloaded APK (after a successful update, or when the user changes their mind). */
    @PluginMethod
    public void cleanup(PluginCall call) {
        File f = apkFile();
        //noinspection ResultOfMethodCallIgnored
        f.delete();
        //noinspection ResultOfMethodCallIgnored
        new File(f.getPath() + ".part").delete();
        call.resolve();
    }
}
