package com.volodymyrholovan.shpyhun;

import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // A room link opens its room once. Reopened from the recents or rebuilt by the system, the activity
        // gets the same intent again, long after that evening is over.
        Intent intent = getIntent();
        boolean again = savedInstanceState != null || (intent != null && (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0);
        if (again && intent != null && intent.getData() != null) setIntent(new Intent(intent).setData(null));
        registerPlugin(DevicePlugin.class);
        registerPlugin(UpdaterPlugin.class);
        // super switches from the launch theme to the app theme; the window must not be built before that.
        super.onCreate(savedInstanceState);
        // Draw behind the system bars; the page pads itself with the safe-area insets.
        // Start with light icons on the night stock; src/native.ts switches them with the theme.
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            // Let the window reach into camera cutouts on every side (landscape too); the WebView is
            // still padded clear of them, and the cutout band is painted in the theme colour
            // instead of a black letterbox.
            android.view.WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            // No grey scrim over the dark game screens with 3-button navigation.
            getWindow().setNavigationBarContrastEnforced(false);
            getWindow().setStatusBarContrastEnforced(false);
        }

        WebView webView = getBridge().getWebView();
        WebSettings settings = webView.getSettings();
        // Honour the page's viewport meta: tablets get a larger, scaled-up layout (see src/ui/scale.ts).
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        // A party game must look the same on every phone: the layout is sized by the app, not the font setting.
        settings.setTextZoom(100);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        // No long-press haptic or selection handles on the hold-to-reveal pad.
        webView.setHapticFeedbackEnabled(false);
        webView.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
    }
}
