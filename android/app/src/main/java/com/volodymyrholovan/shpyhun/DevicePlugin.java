package com.volodymyrholovan.shpyhun;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.verify.domain.DomainVerificationManager;
import android.content.pm.verify.domain.DomainVerificationUserState;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.view.View;
import android.util.Base64;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.WindowManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import androidx.activity.result.ActivityResult;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

import org.json.JSONException;

/**
 * Small native helpers the web layer cannot do well inside a WebView:
 * hiding the screen from screenshots and the recents preview while roles are on it,
 * keeping the screen on during a round, and vibration patterns.
 */
@CapacitorPlugin(name = "Device")
public class DevicePlugin extends Plugin {

    private void setFlag(PluginCall call, int flag) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        final Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            if (on) activity.getWindow().addFlags(flag);
            else activity.getWindow().clearFlags(flag);
            call.resolve();
        });
    }

    /** FLAG_SECURE: no screenshots, screen recording or recents thumbnail. */
    @PluginMethod
    public void setSecure(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        final Activity activity = getActivity();
        if (activity != null && Build.VERSION.SDK_INT >= 34 && getBridge() != null) {
            // Android 14+: only real accessibility tools (not any app with an accessibility service) may read a secret screen.
            activity.runOnUiThread(() -> getBridge().getWebView().setAccessibilityDataSensitive(
                on ? android.view.View.ACCESSIBILITY_DATA_SENSITIVE_YES : android.view.View.ACCESSIBILITY_DATA_SENSITIVE_AUTO));
        }
        setFlag(call, WindowManager.LayoutParams.FLAG_SECURE);
    }

    @PluginMethod
    public void setKeepAwake(PluginCall call) {
        setFlag(call, WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    @PluginMethod
    public void vibrate(PluginCall call) {
        JSArray raw = call.getArray("pattern");
        long[] timings;
        try {
            int n = raw == null ? 0 : Math.min(raw.length(), 16);
            if (n == 0) {
                call.resolve();
                return;
            }
            // Web pattern [on, off, on…] → Android waveform [delay, on, off, on…].
            timings = new long[n + 1];
            timings[0] = 0;
            for (int i = 0; i < n; i++) timings[i + 1] = Math.max(0, Math.min(2000, raw.getLong(i)));
        } catch (JSONException e) {
            call.resolve();
            return;
        }
        try {
            Vibrator vibrator;
            Context ctx = getContext();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vibrator = vm == null ? null : vm.getDefaultVibrator();
            } else {
                vibrator = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(timings, -1));
                } else {
                    vibrator.vibrate(timings, -1);
                }
            }
        } catch (RuntimeException ignored) {
            // A missing or busy vibrator is never worth an error in the game.
        }
        call.resolve();
    }

    private static final int MAX_READ_BYTES = 8_000_000;

    private static JSObject status(String value) {
        JSObject r = new JSObject();
        r.put("status", value);
        return r;
    }

    /** Bytes waiting for the "save as" picker. Kept out of the PluginCall: Android saves the call's
     *  data in the activity state while the picker is open, and a large backup there crashes the app. */
    private byte[] pendingSave = null;
    /** One system picker at a time (a double tap would mix up the results). */
    private boolean pickerOpen = false;

    @Override
    protected Bundle saveInstanceState() {
        return null; // never persist call data (see pendingSave)
    }

    /** "Save as…" through the system file picker (no storage permission on any Android version). */
    @PluginMethod
    public void saveDocument(PluginCall call) {
        String text = call.getString("data");
        if (text == null) {
            call.resolve(status("failed"));
            return;
        }
        if (pickerOpen) {
            call.resolve(status("cancelled"));
            return;
        }
        pendingSave = text.getBytes(StandardCharsets.UTF_8);
        call.getData().remove("data");
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(call.getString("mime", "application/json"));
        intent.putExtra(Intent.EXTRA_TITLE, call.getString("name", "shpyhun.json"));
        try {
            pickerOpen = true;
            startActivityForResult(call, intent, "onDocumentCreated");
        } catch (RuntimeException e) {
            pickerOpen = false;
            pendingSave = null;
            call.resolve(status("failed"));
        }
    }

    @ActivityCallback
    private void onDocumentCreated(PluginCall call, ActivityResult result) {
        pickerOpen = false;
        final byte[] bytes = pendingSave;
        pendingSave = null;
        Intent data = result.getData();
        final Uri uri = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            if (call != null) call.resolve(status("cancelled"));
            return;
        }
        if (bytes == null) {
            // The app was recreated while the picker was open: don't leave an empty file behind.
            try {
                DocumentsContract.deleteDocument(getContext().getContentResolver(), uri);
            } catch (Exception ignored) {
                // nothing more to do
            }
            if (call != null) call.resolve(status("failed"));
            return;
        }
        getBridge().execute(() -> {
            boolean ok = write(uri, bytes, "wt") || write(uri, bytes, "w");
            if (call != null) call.resolve(status(ok ? "saved" : "failed"));
        });
    }

    private boolean write(Uri uri, byte[] bytes, String mode) {
        try (OutputStream os = getContext().getContentResolver().openOutputStream(uri, mode)) {
            if (os == null) return false;
            os.write(bytes);
            os.flush();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Pick any file through the system picker; the web layer validates the content. */
    @PluginMethod
    public void openDocument(PluginCall call) {
        if (pickerOpen) {
            call.resolve(status("cancelled"));
            return;
        }
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        // Messengers save JSON as octet-stream or text; filtering by type would grey those out.
        intent.setType("*/*");
        try {
            pickerOpen = true;
            startActivityForResult(call, intent, "onDocumentOpened");
        } catch (RuntimeException e) {
            pickerOpen = false;
            call.resolve(status("unreadable"));
        }
    }

    @ActivityCallback
    private void onDocumentOpened(PluginCall call, ActivityResult result) {
        pickerOpen = false;
        if (call == null) return;
        Intent data = result.getData();
        final Uri uri = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            call.resolve(status("cancelled"));
            return;
        }
        // Only documents from a provider: never file:// (that could point at the app's own private files).
        if (!"content".equals(uri.getScheme())) {
            call.resolve(status("unreadable"));
            return;
        }
        getBridge().execute(() -> {
            try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
                if (in == null) {
                    call.resolve(status("unreadable"));
                    return;
                }
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) != -1) {
                    out.write(buf, 0, n);
                    if (out.size() > MAX_READ_BYTES) {
                        call.resolve(status("too-big"));
                        return;
                    }
                }
                JSObject r = status("ok");
                r.put("name", nameOf(uri));
                r.put("base64", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
                call.resolve(r);
            } catch (Exception e) {
                call.resolve(status("unreadable"));
            }
        });
    }

    private String nameOf(Uri uri) {
        String name = uri.getLastPathSegment();
        try (android.database.Cursor c = getContext().getContentResolver().query(uri, new String[] { android.provider.OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) name = c.getString(0);
        } catch (Exception ignored) {
            // the name is only cosmetic
        }
        return name == null ? "file" : name;
    }

    private static final String LINK_HOST = "volodymyr-holovan.github.io";

    /**
     * Whether room links open in this app: "on", "off", or "none" where there is nothing to set (before
     * Android 12 the system asks by itself which app to use).
     */
    @PluginMethod
    public void linkState(PluginCall call) {
        String state = "none";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                DomainVerificationManager m = getContext().getSystemService(DomainVerificationManager.class);
                DomainVerificationUserState u = m.getDomainVerificationUserState(getContext().getPackageName());
                Integer host = u == null ? null : u.getHostToStateMap().get(LINK_HOST);
                boolean on = u != null && u.isLinkHandlingAllowed() && host != null && host != DomainVerificationUserState.DOMAIN_STATE_NONE;
                state = on ? "on" : "off";
            } catch (Exception ignored) {
                // a phone without this service: nothing to offer
            }
        }
        JSObject r = new JSObject();
        r.put("state", state);
        call.resolve(r);
    }

    /** The system's page «Open by default» of this app. */
    @PluginMethod
    public void openLinkSettings(PluginCall call) {
        Uri app = Uri.parse("package:" + getContext().getPackageName());
        String page = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS : Settings.ACTION_APPLICATION_DETAILS_SETTINGS;
        try {
            getActivity().startActivity(new Intent(page, app));
        } catch (RuntimeException e) {
            try {
                getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app));
            } catch (RuntimeException ignored) {
                // no settings page at all: nothing more to do
            }
        }
        call.resolve();
    }

    private int lastW = -1;
    private int lastH = -1;

    /** The WebView's own size in dp (insets and split-screen included), falling back to the configuration. */
    private JSObject windowInfo() {
        JSObject r = new JSObject();
        // Device class from the window (the keyboard never changes it), layout width from the WebView.
        Configuration cfg = getContext().getResources().getConfiguration();
        r.put("classWidth", cfg.screenWidthDp);
        r.put("classHeight", cfg.screenHeightDp);
        View v = getBridge() == null ? null : getBridge().getWebView();
        float density = getContext().getResources().getDisplayMetrics().density;
        if (v != null && v.getWidth() > 0 && v.getHeight() > 0 && density > 0) {
            r.put("width", (int) Math.floor(v.getWidth() / density));
            r.put("height", (int) Math.floor(v.getHeight() / density));
        } else {
            r.put("width", cfg.screenWidthDp);
            r.put("height", cfg.screenHeightDp);
        }
        return r;
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        // After the system re-lays out the window for the new orientation.
        View v = getBridge() == null ? null : getBridge().getWebView();
        if (v != null) v.post(this::applyWindowColor);
        else applyWindowColor();
    }

    @Override
    public void load() {
        View v = getBridge().getWebView();
        v.addOnLayoutChangeListener((view, l, t, rgt, b, ol, ot, or, ob) -> {
            int w = rgt - l;
            int h = b - t;
            if (w <= 0 || h <= 0 || (w == lastW && h == lastH)) return;
            lastW = w;
            lastH = h;
            notifyListeners("window", windowInfo());
        });
    }

    /** Window size in dp: the web layer picks the tablet scale from it (src/ui/scale.ts). */
    @PluginMethod
    public void getWindow(PluginCall call) {
        call.resolve(windowInfo());
    }

    /** Last colour set by the page; re-applied after rotation (SystemBars puts the theme's colour and icons back). */
    private Integer windowColor = null;
    private boolean darkGround = true;

    private void applyWindowColor() {
        final Activity activity = getActivity();
        final Integer c = windowColor;
        if (activity == null || c == null) return;
        activity.runOnUiThread(() -> {
            // Never Window.setBackgroundDrawable: it resets the decor view's padding, which is what keeps the
            // page inside the safe area, and the page jumps to the full height of the glass and back.
            View decor = activity.getWindow().getDecorView();
            decor.setBackgroundColor(c);
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(activity.getWindow(), decor);
            bars.setAppearanceLightStatusBars(!darkGround);
            bars.setAppearanceLightNavigationBars(!darkGround);
        });
    }

    /** Colour of the safe-area bands around the page (status bar, navigation bar, camera cutouts); `dark`: their icons are light. */
    @PluginMethod
    public void setWindowColor(PluginCall call) {
        try {
            windowColor = Color.parseColor(call.getString("color", "#1D6B5A"));
        } catch (IllegalArgumentException e) {
            call.resolve();
            return;
        }
        darkGround = !Boolean.FALSE.equals(call.getBoolean("dark", true));
        applyWindowColor();
        call.resolve();
    }
}
