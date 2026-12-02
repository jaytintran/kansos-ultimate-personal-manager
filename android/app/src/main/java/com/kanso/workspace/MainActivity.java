package com.kanso.workspace;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.os.PowerManager;
import android.view.View;
import android.view.Window;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    public static final String CHROME_PREFS_NAME = "kanso_chrome_prefs";
    public static final String CHROME_COLOR_KEY = "chrome_bg_color";
    public static final String CHROME_DARK_KEY = "chrome_is_dark";
    public static volatile boolean backgroundAudioActive = false;
    public static volatile boolean backgroundVideoSpoofActive = false;
    public static volatile boolean isAppBackgrounded = false;

    private boolean lastImeVisible = false;
    private boolean activityStopped = false;
    private boolean screenReceiverRegistered = false;

    private final BroadcastReceiver screenStateReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null) return;
            String action = intent.getAction();
            if (Intent.ACTION_SCREEN_OFF.equals(action)) {
                updateBackgroundState(true, "screen_off");
            } else if (Intent.ACTION_USER_PRESENT.equals(action) || Intent.ACTION_SCREEN_ON.equals(action)) {
                if (!activityStopped && isDeviceInteractive()) {
                    updateBackgroundState(false, "screen_on");
                }
            }
        }
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(KansoSafPlugin.class);
        super.onCreate(savedInstanceState);

        SharedPreferences prefs = getSharedPreferences(CHROME_PREFS_NAME, Context.MODE_PRIVATE);
        int initialColor = prefs.getInt(CHROME_COLOR_KEY, Color.WHITE);
        boolean initialDark = prefs.getBoolean(CHROME_DARK_KEY, false);
        applySystemChrome(this, initialColor, initialDark);

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                boolean imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime()) && ime.bottom > 0;
                if (imeVisible != lastImeVisible) {
                    lastImeVisible = imeVisible;
                    dispatchImeChangeToWebView(imeVisible);
                }
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return new WindowInsetsCompat.Builder(windowInsets)
                    .setInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(), Insets.NONE)
                    .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                    .setVisible(WindowInsetsCompat.Type.ime(), false)
                    .build();
            });
            ViewCompat.requestApplyInsets(contentView);
        }

        registerScreenStateReceiver();
        configureWebViewForMedia();
    }

    private void registerScreenStateReceiver() {
        if (screenReceiverRegistered) return;
        try {
            IntentFilter filter = new IntentFilter();
            filter.addAction(Intent.ACTION_SCREEN_OFF);
            filter.addAction(Intent.ACTION_SCREEN_ON);
            filter.addAction(Intent.ACTION_USER_PRESENT);
            ContextCompat.registerReceiver(this, screenStateReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED);
            screenReceiverRegistered = true;
        } catch (Exception ignored) {
            // Ignore on restricted environments
        }
    }

    private boolean isDeviceInteractive() {
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        return pm == null || pm.isInteractive();
    }

    private void updateBackgroundState(boolean backgrounded, String reason) {
        if (isAppBackgrounded == backgrounded) return;
        isAppBackgrounded = backgrounded;
        dispatchBackgroundStateToWebView(backgrounded, reason);
    }

    private void dispatchBackgroundStateToWebView(boolean backgrounded, String reason) {
        if (this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }
        final WebView webView = this.bridge.getWebView();
        final String eventName = backgrounded ? "kanso:android-background" : "kanso:android-foreground";
        final String safeReason = reason == null ? "" : reason.replace("'", "");
        final long nowMs = System.currentTimeMillis();
        final String js = "window.dispatchEvent(new CustomEvent('" + eventName + "', { detail: { reason: '" + safeReason + "', timestamp: " + nowMs + " } }));";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    private void dispatchImeChangeToWebView(boolean open) {
        if (this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }
        final WebView webView = this.bridge.getWebView();
        final String js = "window.dispatchEvent(new CustomEvent('kanso:ime-change', { detail: { open: " + open + " } }));";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    @Override
    public void onStart() {
        super.onStart();
        activityStopped = false;
        configureWebViewForMedia();
        if (isDeviceInteractive()) {
            updateBackgroundState(false, "app_start");
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        activityStopped = false;
        configureWebViewForMedia();
        if (isDeviceInteractive()) {
            updateBackgroundState(false, "app_resume");
        }
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            ViewCompat.requestApplyInsets(contentView);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus) {
            keepWebViewAliveIfPlaying();
        } else if (!activityStopped && isDeviceInteractive()) {
            updateBackgroundState(false, "window_focus");
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        if (!isDeviceInteractive()) {
            updateBackgroundState(true, "screen_off");
        }
        keepWebViewAliveIfPlaying();
    }

    @Override
    public void onStop() {
        super.onStop();
        activityStopped = true;
        updateBackgroundState(true, isDeviceInteractive() ? "app_stop" : "screen_off");
        keepWebViewAliveIfPlaying();
    }

    @Override
    public void onDestroy() {
        if (screenReceiverRegistered) {
            screenReceiverRegistered = false;
            try {
                unregisterReceiver(screenStateReceiver);
            } catch (Exception ignored) {
                // Ignore if already unregistered
            }
        }
        if (isFinishing()) {
            backgroundAudioActive = false;
            backgroundVideoSpoofActive = false;
            isAppBackgrounded = false;
            try {
                stopService(new Intent(this, KansoMediaPlaybackService.class));
            } catch (Exception ignored) {
                // Safe cleanup
            }
        }
        super.onDestroy();
    }

    private void keepWebViewAliveIfPlaying() {
        if (!backgroundAudioActive || this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }
        final WebView webView = this.bridge.getWebView();
        webView.onResume();
        webView.resumeTimers();
        if (backgroundVideoSpoofActive) {
            webView.dispatchWindowVisibilityChanged(View.VISIBLE);
        }
        webView.post(() -> {
            if (backgroundAudioActive) {
                webView.onResume();
                webView.resumeTimers();
                if (backgroundVideoSpoofActive) {
                    webView.dispatchWindowVisibilityChanged(View.VISIBLE);
                }
            }
        });
        if (backgroundVideoSpoofActive) {
            webView.postDelayed(() -> {
                if (backgroundAudioActive && backgroundVideoSpoofActive) {
                    webView.onResume();
                    webView.resumeTimers();
                    webView.dispatchWindowVisibilityChanged(View.VISIBLE);
                }
            }, 250);
        }
    }

    public static void applySystemChrome(Activity activity, int colorInt, boolean isDark) {
        if (activity == null) return;
        Window window = activity.getWindow();
        if (window != null) {
            window.setStatusBarColor(colorInt);
            window.setNavigationBarColor(colorInt);
            View decor = window.getDecorView();
            if (decor != null) {
                decor.setBackgroundColor(colorInt);
                WindowInsetsControllerCompat controller = new WindowInsetsControllerCompat(window, decor);
                controller.setAppearanceLightStatusBars(!isDark);
                controller.setAppearanceLightNavigationBars(!isDark);
            }
        }
        View contentView = activity.findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(colorInt);
            ViewCompat.requestApplyInsets(contentView);
        }
    }

    private void configureWebViewForMedia() {
        if (this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }
        WebView webView = this.bridge.getWebView();
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalFadingEdgeEnabled(false);
        webView.setHorizontalFadingEdgeEnabled(false);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
    }
}
