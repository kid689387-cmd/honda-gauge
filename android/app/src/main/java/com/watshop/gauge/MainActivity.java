package com.watshop.gauge;

// WATshop app: DASH / DYNO / TUNE pages bundled in assets/app, served at
// http://192.168.4.1/app/ (same origin as the gauge, so the page can call the
// gauge's /api/* directly). The app page opens even without the gauge (TUNE
// works offline); the gauge's own full page is one tap away in the menu.
//  - joins the gauge WiFi itself (Android 10+) and binds the app to it, so the
//    page loads even though that WiFi has no internet (mobile data keeps working)
//  - file pickers for uploads, downloads saved to Download/WATshop
//  - window.Android.saveFile(name, mime, base64) for files the page builds itself

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.Uri;
import android.net.wifi.WifiNetworkSpecifier;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceResponse;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {
    static final String URL_HOME = "http://192.168.4.1/";          // gauge's own page
    static final String URL_APP = "http://192.168.4.1/app/index.html"; // bundled page
    static final String SSID = "HondaGauge";
    static final String PASS = "12345678";
    static final int REQ_FILE = 7;
    static final int BG = Color.rgb(11, 17, 25);

    WebView web;
    LinearLayout cover;          // shown while connecting / on errors
    TextView coverMsg;
    ConnectivityManager cm;
    ConnectivityManager.NetworkCallback netCb;
    Network gaugeNet;
    volatile String netState = "connecting";   // connecting / ok / fail / lost (read by the page)
    ValueCallback<Uri[]> fileCb;
    final Handler ui = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        cover = buildCover();                       // only for errors on the gauge's full page
        cover.setVisibility(View.GONE);
        root.addView(cover, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        setupWeb();
        web.loadUrl(URL_APP);
        connect();
    }

    // ------------------------------------------------------------ connecting
    LinearLayout buildCover() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        l.setBackgroundColor(BG);
        l.setPadding(48, 48, 48, 48);
        ImageView logo = new ImageView(this);           // WATshop logo (res/drawable-nodpi/logo.png)
        logo.setImageResource(R.drawable.logo);
        logo.setAdjustViewBounds(true);
        logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        l.addView(logo, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        coverMsg = new TextView(this);
        coverMsg.setTextColor(Color.rgb(200, 212, 226));
        coverMsg.setTextSize(17);
        coverMsg.setGravity(Gravity.CENTER);
        coverMsg.setPadding(0, 32, 0, 32);
        l.addView(coverMsg);
        Button retry = new Button(this);
        retry.setText("กลับหน้าแอพ");
        retry.setOnClickListener(v -> openApp());
        l.addView(retry, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        Button wifi = new Button(this);
        wifi.setText("เปิดตั้งค่า WiFi");
        wifi.setOnClickListener(v -> startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS)));
        l.addView(wifi, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return l;
    }

    void showCover(String msg) {
        ui.post(() -> { coverMsg.setText(msg); cover.setVisibility(View.VISIBLE); });
    }

    void openApp() {
        ui.post(() -> { cover.setVisibility(View.GONE); web.loadUrl(URL_APP); });
    }

    boolean onApp() {
        String u = web.getUrl();
        return u == null || u.startsWith("http://192.168.4.1/app/");
    }

    void connect() {
        netState = "connecting";
        if (netCb != null) { try { cm.unregisterNetworkCallback(netCb); } catch (Exception ignored) {} netCb = null; }
        NetworkRequest.Builder rb = new NetworkRequest.Builder()
                .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        if (Build.VERSION.SDK_INT >= 29) {
            // Android 10+: ask the system to join the gauge WiFi for this app only
            rb.setNetworkSpecifier(new WifiNetworkSpecifier.Builder()
                    .setSsid(SSID).setWpa2Passphrase(PASS).build());
        }
        netCb = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network n) {
                gaugeNet = n;
                cm.bindProcessToNetwork(n);          // all app traffic goes to the gauge WiFi
                netState = "ok";
            }
            @Override public void onUnavailable() {
                netState = "fail";
                toast("ต่อ WiFi " + SSID + " ไม่ได้ · เปิดเกจ และเปิด \"แอพมือถือ\" ในตั้งค่า → WiFi ของเกจ แล้วกด ☰ → เชื่อมต่อใหม่");
            }
            @Override public void onLost(Network n) {
                if (n.equals(gaugeNet)) {
                    gaugeNet = null;
                    cm.bindProcessToNetwork(null);
                    netState = "lost";
                }
            }
        };
        try {
            if (Build.VERSION.SDK_INT >= 29) cm.requestNetwork(rb.build(), netCb, 30000);
            else cm.requestNetwork(rb.build(), netCb);
        } catch (Exception e) {
            netState = "fail";
            toast("เชื่อมต่อไม่ได้: " + e.getMessage());
        }
    }

    // ------------------------------------------------------------ web view
    void setupWeb() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setBackgroundColor(BG);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                String path = u.getPath();
                if ("192.168.4.1".equals(u.getHost()) && path != null && path.startsWith("/app/")) return asset(path.substring(5));
                return null;
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame() && !String.valueOf(r.getUrl().getPath()).startsWith("/app/")) showCover("เปิดหน้าเกจไม่ได้ (ยังไม่ได้ต่อ WiFi เกจ?)\n" + e.getDescription());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                String[] types = p.getAcceptTypes();
                i.setType(types != null && types.length > 0 && types[0].startsWith("image") ? "image/*" : "*/*");
                try { startActivityForResult(Intent.createChooser(i, "เลือกไฟล์"), REQ_FILE); }
                catch (Exception e) { fileCb = null; return false; }
                return true;
            }
        });
        web.setDownloadListener((url, ua, cd, mime, len) -> {
            String name = URLUtil.guessFileName(url, cd, mime);
            toast("กำลังดาวน์โหลด " + name);
            new Thread(() -> download(url, name, mime)).start();
        });
    }

    static final Map<String, String> MIME = new HashMap<>();
    static {
        MIME.put("html", "text/html"); MIME.put("js", "application/javascript"); MIME.put("css", "text/css");
        MIME.put("png", "image/png"); MIME.put("webp", "image/webp"); MIME.put("json", "application/json");
    }

    WebResourceResponse asset(String name) {
        if (name.isEmpty()) name = "index.html";
        if (name.contains("..")) return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, null);
        String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase();
        String mime = MIME.containsKey(ext) ? MIME.get(ext) : "application/octet-stream";
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        try {
            return new WebResourceResponse(mime, "utf-8", 200, "OK", h, getAssets().open("app/" + name));
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", h, null);
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_FILE && fileCb != null) {
            Uri[] r = null;
            if (res == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    r = new Uri[n];
                    for (int k = 0; k < n; k++) r[k] = data.getClipData().getItemAt(k).getUri();
                } else if (data.getData() != null) r = new Uri[]{data.getData()};
            }
            fileCb.onReceiveValue(r);
            fileCb = null;
            return;
        }
        super.onActivityResult(req, res, data);
    }

    // ------------------------------------------------------------ saving files
    void download(String url, String name, String mime) {
        try {
            HttpURLConnection c = (HttpURLConnection) (gaugeNet != null ? gaugeNet.openConnection(new URL(url)) : new URL(url).openConnection());
            c.setConnectTimeout(8000);
            c.setReadTimeout(30000);
            try (InputStream in = c.getInputStream()) {
                String where = save(name, mime, in);
                toast("บันทึกแล้ว: " + where);
            }
        } catch (Exception e) {
            toast("ดาวน์โหลดไม่สำเร็จ: " + e.getMessage());
        }
    }

    // Writes to Download/WATshop (Android 10+) or the app's own download folder.
    String save(String name, String mime, InputStream in) throws Exception {
        if (mime == null || mime.isEmpty()) mime = "application/octet-stream";
        OutputStream out;
        String where;
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, name);
            v.put(MediaStore.Downloads.MIME_TYPE, mime);
            v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/WATshop");
            Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (u == null) throw new Exception("สร้างไฟล์ไม่ได้");
            out = getContentResolver().openOutputStream(u);
            where = "Download/WATshop/" + name;
        } else {
            File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            File f = new File(dir, name);
            out = new FileOutputStream(f);
            where = f.getAbsolutePath();
        }
        try (OutputStream o = out) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
        }
        return where;
    }

    class Bridge {
        @JavascriptInterface
        public void saveFile(String name, String mime, String b64) {
            try {
                byte[] data = Base64.decode(b64, Base64.DEFAULT);
                String where = save(name, mime, new java.io.ByteArrayInputStream(data));
                toast("บันทึกแล้ว: " + where);
            } catch (Exception e) {
                toast("บันทึกไม่สำเร็จ: " + e.getMessage());
            }
        }
        @JavascriptInterface
        public boolean isApp() { return true; }
        @JavascriptInterface
        public String net() { return netState; }
        @JavascriptInterface
        public void reconnect() { ui.post(MainActivity.this::connect); }
        @JavascriptInterface
        public void wifiSettings() { ui.post(() -> startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS))); }
        @JavascriptInterface
        public String version() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
            catch (Exception e) { return ""; }
        }
    }

    void toast(String m) { ui.post(() -> Toast.makeText(this, m, Toast.LENGTH_LONG).show()); }

    @Override
    public void onBackPressed() {
        if (cover.getVisibility() == View.VISIBLE || !onApp()) { openApp(); return; }   // gauge page -> back to the app
        web.evaluateJavascript("window.appBack?appBack():false", v -> {
            if (!"true".equals(v)) finish();
        });
    }

    @Override
    protected void onDestroy() {
        if (netCb != null) { try { cm.unregisterNetworkCallback(netCb); } catch (Exception ignored) {} }
        cm.bindProcessToNetwork(null);
        super.onDestroy();
    }
}
