package com.ottopuzzlehunt.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * O.T.T.O for Android. The game (the repository's web/ folder) is packed inside the app and shown
 * in a WebView. Nothing is downloaded: WebViewAssetLoader answers every request from the app's own
 * files, at an address Android reserves for this (it never goes to the network).
 */
public class MainActivity extends Activity {

    private static final String HOST = WebViewAssetLoader.DEFAULT_DOMAIN;
    private static final String HOME = "https://" + HOST + "/assets/index.html";

    private FrameLayout root;
    private WebView web;
    private WebViewAssetLoader assets;
    private String shareJs = "";
    private Object backCallback;        // OnBackInvokedCallback on API 33+ (an Object so older phones can load this class)
    private boolean backOn = false;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        shareJs = readAsset("share-bridge.js");
        assets = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        root = new FrameLayout(this);
        setContentView(root);
        applyInsets();
        createWebView();
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(HOME);
    }

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    private void createWebView() {
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // progress is saved here
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "OttoNative");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new Client());
    }

    private static boolean isOurs(Uri u) {
        return "https".equals(u.getScheme()) && HOST.equals(u.getHost());
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            return assets.shouldInterceptRequest(req.getUrl());
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (isOurs(u)) return false;
            if ("https".equals(u.getScheme())) {                      // any outside link opens in the phone's browser
                try { startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
                catch (ActivityNotFoundException ignored) { }
            }
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            view.evaluateJavascript(shareJs, null);
            syncBack();
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) { syncBack(); }

        // If the page's process dies (low memory), rebuild it instead of letting Android close the app.
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            root.removeView(view);
            view.destroy();
            if (view == web) { createWebView(); web.loadUrl(HOME); syncBack(); }
            return true;
        }
    }

    // ---------- Back ----------
    // Apps that target Android 16 no longer get onBackPressed(), so on API 33+ a callback is registered
    // while there's a page to go back to, and removed when Back should close the app.
    private void syncBack() {
        if (Build.VERSION.SDK_INT < 33 || web == null) return;
        boolean want = web.canGoBack();
        if (want == backOn) return;
        OnBackInvokedDispatcher d = getOnBackInvokedDispatcher();
        if (backCallback == null) backCallback = (OnBackInvokedCallback) () -> { if (web != null && web.canGoBack()) web.goBack(); else finish(); };
        if (want) d.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, (OnBackInvokedCallback) backCallback);
        else d.unregisterOnBackInvokedCallback((OnBackInvokedCallback) backCallback);
        backOn = want;
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {                                     // API 24 to 32
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    // Keep the game clear of the status bar, navigation bar, notch and keyboard.
    private void applyInsets() {
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets b = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                v.setPadding(b.left, b.top, b.right, b.bottom);
                return WindowInsets.CONSUMED;
            });
        } else {
            root.setFitsSystemWindows(true);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() { super.onPause(); web.onPause(); }       // music stops when you leave the app

    @Override
    protected void onResume() { super.onResume(); web.onResume(); }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    // ---------- sharing ----------
    private class Bridge {
        @JavascriptInterface
        public void share(String json) { runOnUiThread(() -> doShare(json)); }
    }

    private void doShare(String json) {
        try {
            JSONObject d = new JSONObject(json);
            String text = (d.optString("text", "") + " " + d.optString("url", "")).trim();
            String png = d.optString("png", "");
            Intent send = new Intent(Intent.ACTION_SEND);
            if (!png.isEmpty()) {
                File dir = new File(getCacheDir(), "share");
                if (!dir.exists() && !dir.mkdirs()) return;
                File out = new File(dir, "otto-score.png");
                try (FileOutputStream fo = new FileOutputStream(out)) { fo.write(Base64.decode(png, Base64.DEFAULT)); }
                send.setType("image/png");
                send.putExtra(Intent.EXTRA_STREAM, FileProvider.getUriForFile(this, getPackageName() + ".files", out));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } else send.setType("text/plain");
            if (!text.isEmpty()) send.putExtra(Intent.EXTRA_TEXT, text);
            startActivity(Intent.createChooser(send, "Share"));
        } catch (Exception ignored) { }
    }

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096]; int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString(StandardCharsets.UTF_8.name());
        } catch (Exception e) { return ""; }
    }
}
