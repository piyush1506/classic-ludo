package com.banji.ludo;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureSystemBars();
        tuneWebView();
    }

    private void configureSystemBars() {
        Window window = getWindow();
        // Keep WebView safely below the status bar and above the navigation bar
        // so top header buttons are never hidden behind battery/time icons.
        WindowCompat.setDecorFitsSystemWindows(window, true);
        window.setStatusBarColor(Color.parseColor("#081432"));
        window.setNavigationBarColor(Color.parseColor("#081432"));
    }

    private void tuneWebView() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        // Remove the overscroll glow so fast lobby scrolling never stutters,
        // and paint the app background instead of white during transitions.
        getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
        getBridge().getWebView().setBackgroundColor(Color.parseColor("#081432"));
    }
}
