package app.tvtuner.diag;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.PermissionInfo;
import android.content.pm.ProviderInfo;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Typeface;
import android.media.tv.TvContentRating;
import android.media.tv.TvContract;
import android.media.tv.TvInputInfo;
import android.media.tv.TvInputManager;
import android.media.tv.TvTrackInfo;
import android.media.tv.TvView;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.File;
import java.io.FileWriter;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Aşama 1 teşhis uygulaması. Düz View + Java, kütüphane yok.
 * Her şey ekrana, logcat'e (etiket TVDIAG) ve dosyaya yazılır.
 */
public class MainActivity extends Activity {

    static final String TAG = "TVDIAG";
    static final String PERM_READ = "com.android.providers.tv.permission.READ_EPG_DATA";
    static final String PERM_WRITE = "com.android.providers.tv.permission.WRITE_EPG_DATA";
    static final String PERM_ALL = "com.android.providers.tv.permission.ACCESS_ALL_EPG_DATA";
    static final Pattern INTERESTING = Pattern.compile(
            "(?i).*(tv|channel|epg|mtk|mediatek|cvte|dtv|atv|tuner|live).*");
    static final int MAX_LINES = 600;
    static final long TUNE_TIMEOUT_MS = 12000;
    static final int MATCH_DISABLED_COMPONENTS = 0x00000200; // API 24 sabiti

    static class Target {
        final String label;
        final String inputId;
        final Uri uri;
        Target(String label, String inputId, Uri uri) {
            this.label = label; this.inputId = inputId; this.uri = uri;
        }
    }

    final Handler ui = new Handler(Looper.getMainLooper());
    final long t0 = SystemClock.elapsedRealtime();
    final ArrayList<String> lines = new ArrayList<>();
    final List<Target> targets = new ArrayList<>();

    TvView tvView;
    TextView logView;
    TextView statusView;
    ScrollView scroll;
    View overlay;
    TvInputManager tim;
    FileWriter fileLog;
    boolean refreshPosted;
    boolean follow = true;
    boolean testsStarted;
    boolean testsRunning;
    int cur = -1;
    long tuneStartedAt;
    boolean videoOkForCurrent;
    String digitBuf = "";

    final Runnable refresh = new Runnable() {
        @Override public void run() {
            refreshPosted = false;
            StringBuilder sb = new StringBuilder();
            synchronized (lines) {
                for (String s : lines) sb.append(s).append('\n');
            }
            logView.setText(sb);
            if (follow) scroll.post(new Runnable() {
                @Override public void run() { scroll.fullScroll(View.FOCUS_DOWN); }
            });
        }
    };

    final Runnable tuneTimeout = new Runnable() {
        @Override public void run() {
            if (!videoOkForCurrent) {
                L("!! " + (TUNE_TIMEOUT_MS / 1000) + " sn içinde onVideoAvailable GELMEDİ (hedef #" + (cur + 1) + ")");
            }
        }
    };

    final Runnable permFallback = new Runnable() {
        @Override public void run() { L("İzin cevabı 15 sn gelmedi, testler yine de başlıyor."); startTests(); }
    };

    final Runnable digitCommit = new Runnable() {
        @Override public void run() {
            if (digitBuf.length() == 0) return;
            int n = Integer.parseInt(digitBuf);
            digitBuf = "";
            if (n >= 1 && n <= targets.size()) tuneTo(n - 1);
            else L("Numara " + n + " yok (hedef sayısı " + targets.size() + ")");
        }
    };

    // ---------------------------------------------------------------- UI

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);

        tvView = new TvView(this);
        tvView.setFocusable(false);
        tvView.setFocusableInTouchMode(false);
        root.addView(tvView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        LinearLayout ov = new LinearLayout(this);
        ov.setOrientation(LinearLayout.VERTICAL);
        ov.setBackgroundColor(0xC8000000);
        int pad = dp(8);
        ov.setPadding(pad, pad, pad, pad);

        statusView = new TextView(this);
        statusView.setTextColor(0xFFFFD000);
        statusView.setTextSize(14);
        statusView.setTypeface(Typeface.DEFAULT_BOLD);
        statusView.setText("TV Teşhis v0.1 başlıyor…");
        ov.addView(statusView);

        TextView help = new TextView(this);
        help.setTextColor(0xFF9AD0FF);
        help.setTextSize(11);
        help.setText("CH+/CH-/▲▼: hedef değiştir · 0-9: hedef no · ◀▶: logu kaydır · OK: logu gizle/göster · MENU/INFO/KIRMIZI: testleri tekrarla · GERİ: çık");
        ov.addView(help);

        scroll = new ScrollView(this);
        scroll.setFocusable(false);
        logView = new TextView(this);
        logView.setTextColor(Color.WHITE);
        logView.setTextSize(11);
        logView.setTypeface(Typeface.MONOSPACE);
        scroll.addView(logView);
        ov.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        overlay = ov;
        // Sol %62: log, sağ taraf: video görünsün.
        int w = (int) (getResources().getDisplayMetrics().widthPixels * 0.62f);
        root.addView(ov, new FrameLayout.LayoutParams(w, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.START));
        setContentView(root);
        hideSystemUi();

        try {
            File f = new File(getExternalFilesDir(null), "tvdiag-log.txt");
            fileLog = new FileWriter(f, false);
            L("Log dosyası: " + f.getAbsolutePath());
        } catch (Exception e) {
            L("Log dosyası açılamadı: " + e);
        }

        tim = (TvInputManager) getSystemService(TV_INPUT_SERVICE);
        tvView.setCallback(new DiagCallback());

        if (checkSelfPermission(PERM_READ) != PackageManager.PERMISSION_GRANTED) {
            L("READ_EPG_DATA verilmemiş → çalışma zamanı izni isteniyor (kumandayla 'İzin ver' seçin)…");
            try {
                requestPermissions(new String[]{PERM_READ, PERM_WRITE}, 1);
            } catch (Exception e) {
                L("requestPermissions hata: " + e);
                startTests();
            }
            // İzin penceresi hiç gelmezse 15 sn sonra yine de başla.
            ui.postDelayed(permFallback, 15000);
        } else {
            startTests();
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        for (int i = 0; i < perms.length; i++) {
            L("İzin sonucu: " + perms[i] + " = " + (i < res.length && res[i] == 0 ? "VERİLDİ" : "REDDEDİLDİ"));
        }
        startTests();
    }

    void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density + 0.5f);
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (cur >= 0 && cur < targets.size()) {
            L("onStart → tekrar tune");
            tuneTo(cur);
        }
    }

    @Override
    protected void onStop() {
        // Tuner'ı başka uygulamalara bırak.
        try { tvView.reset(); } catch (Exception ignored) { }
        ui.removeCallbacks(tuneTimeout);
        L("onStop → tvView.reset()");
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        try { if (fileLog != null) fileLog.close(); } catch (Exception ignored) { }
        super.onDestroy();
    }

    // ---------------------------------------------------------------- log

    void L(String msg) {
        long ms = SystemClock.elapsedRealtime() - t0;
        String line = String.format(Locale.US, "[%6.2f] %s", ms / 1000f, msg);
        Log.i(TAG, line);
        synchronized (lines) {
            lines.add(line);
            while (lines.size() > MAX_LINES) lines.remove(0);
            if (fileLog != null) {
                try { fileLog.write(line + "\n"); fileLog.flush(); } catch (Exception ignored) { }
            }
        }
        ui.post(new Runnable() {
            @Override public void run() {
                if (!refreshPosted) { refreshPosted = true; ui.postDelayed(refresh, 60); }
            }
        });
    }

    void section(String s) {
        L("");
        L("======== " + s + " ========");
    }

    void setStatus(final String s) {
        ui.post(new Runnable() {
            @Override public void run() { statusView.setText(s); }
        });
    }

    // ---------------------------------------------------------------- keys

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        // TvView'e (TIS oturumuna) gitmeden önce tuşları biz yakalıyoruz.
        int k = e.getKeyCode();
        if (e.getAction() != KeyEvent.ACTION_DOWN) {
            return k == KeyEvent.KEYCODE_BACK ? super.dispatchKeyEvent(e) : true;
        }
        if (e.getRepeatCount() == 0) {
            L("TUŞ: " + KeyEvent.keyCodeToString(k) + " (" + k + ") scan=" + e.getScanCode());
        }
        switch (k) {
            case KeyEvent.KEYCODE_CHANNEL_UP:
            case KeyEvent.KEYCODE_DPAD_UP:
                step(+1); return true;
            case KeyEvent.KEYCODE_CHANNEL_DOWN:
            case KeyEvent.KEYCODE_DPAD_DOWN:
                step(-1); return true;
            case KeyEvent.KEYCODE_DPAD_LEFT:
                follow = false;
                scroll.smoothScrollBy(0, -(int) (scroll.getHeight() * 0.8f));
                return true;
            case KeyEvent.KEYCODE_DPAD_RIGHT:
                scroll.smoothScrollBy(0, (int) (scroll.getHeight() * 0.8f));
                if (logView.getHeight() - scroll.getScrollY() - scroll.getHeight() < scroll.getHeight()) follow = true;
                return true;
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
                overlay.setVisibility(overlay.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE);
                return true;
            case KeyEvent.KEYCODE_MENU:
            case KeyEvent.KEYCODE_INFO:
            case KeyEvent.KEYCODE_PROG_RED:
                if (!testsRunning) { testsStarted = false; startTests(); }
                return true;
            case KeyEvent.KEYCODE_BACK:
                return super.dispatchKeyEvent(e);
            default:
                if (k >= KeyEvent.KEYCODE_0 && k <= KeyEvent.KEYCODE_9) {
                    digitBuf += (char) ('0' + (k - KeyEvent.KEYCODE_0));
                    setStatus("Hedef no: " + digitBuf + "_");
                    ui.removeCallbacks(digitCommit);
                    ui.postDelayed(digitCommit, 1500);
                    return true;
                }
                return true; // diğer tuşlar sadece loglanır
        }
    }

    void step(int d) {
        if (targets.isEmpty()) { L("Hedef listesi boş."); return; }
        int n = cur < 0 ? 0 : (cur + d + targets.size()) % targets.size();
        tuneTo(n);
    }

    // ---------------------------------------------------------------- tune

    void tuneTo(int i) {
        cur = i;
        Target t = targets.get(i);
        videoOkForCurrent = false;
        tuneStartedAt = SystemClock.elapsedRealtime();
        L(">>> TUNE #" + (i + 1) + "/" + targets.size() + " [" + t.label + "] input=" + t.inputId + " uri=" + t.uri);
        setStatus("#" + (i + 1) + "/" + targets.size() + "  " + t.label);
        ui.removeCallbacks(tuneTimeout);
        try {
            tvView.tune(t.inputId, t.uri);
            L("    tvView.tune() istisnasız döndü (sonuç geri çağrılarda)");
        } catch (Throwable e) {
            L("    tvView.tune() İSTİSNA: " + e);
        }
        ui.postDelayed(tuneTimeout, TUNE_TIMEOUT_MS);
    }

    long sinceTune() { return SystemClock.elapsedRealtime() - tuneStartedAt; }

    static String reasonName(int r) {
        switch (r) {
            case 0: return "UNKNOWN";
            case 1: return "TUNING";
            case 2: return "WEAK_SIGNAL";
            case 3: return "BUFFERING";
            case 4: return "AUDIO_ONLY";
            case 5: return "NOT_CONNECTED";
            default: return "kod " + r;
        }
    }

    class DiagCallback extends TvView.TvInputCallback {
        @Override public void onConnectionFailed(String id) {
            L("CB onConnectionFailed input=" + id + " (+" + sinceTune() + "ms)");
        }
        @Override public void onDisconnected(String id) {
            L("CB onDisconnected input=" + id);
        }
        @Override public void onChannelRetuned(String id, Uri u) {
            L("CB onChannelRetuned input=" + id + " uri=" + u);
        }
        @Override public void onTracksChanged(String id, List<TvTrackInfo> tracks) {
            StringBuilder sb = new StringBuilder();
            if (tracks != null) for (TvTrackInfo t : tracks) {
                sb.append(t.getType() == TvTrackInfo.TYPE_VIDEO ? "V" : t.getType() == TvTrackInfo.TYPE_AUDIO ? "A" : "S")
                        .append(':').append(t.getId());
                if (t.getLanguage() != null) sb.append('(').append(t.getLanguage()).append(')');
                sb.append(' ');
            }
            L("CB onTracksChanged " + (tracks == null ? 0 : tracks.size()) + " iz: " + sb);
        }
        @Override public void onTrackSelected(String id, int type, String trackId) {
            L("CB onTrackSelected type=" + type + " track=" + trackId);
        }
        @Override public void onVideoSizeChanged(String id, int w, int h) {
            L("CB onVideoSizeChanged " + w + "x" + h);
        }
        @Override public void onVideoAvailable(String id) {
            videoOkForCurrent = true;
            L("CB *** onVideoAvailable *** input=" + id + " (+" + sinceTune() + "ms)");
            setStatus("#" + (cur + 1) + " GÖRÜNTÜ VAR  " + (cur >= 0 && cur < targets.size() ? targets.get(cur).label : ""));
        }
        @Override public void onVideoUnavailable(String id, int reason) {
            L("CB onVideoUnavailable reason=" + reasonName(reason) + " (+" + sinceTune() + "ms)");
        }
        @Override public void onContentAllowed(String id) {
            L("CB onContentAllowed");
        }
        @Override public void onContentBlocked(String id, TvContentRating r) {
            L("CB onContentBlocked rating=" + (r == null ? "null" : r.flattenToString()));
        }
        // API 24+: derleme jar'ında yok, @Override olmadan çalışma zamanında çağrılır.
        public void onTimeShiftStatusChanged(String id, int status) {
            L("CB onTimeShiftStatusChanged status=" + status);
        }
        // API 30+
        public void onTuned(String id, Uri u) {
            L("CB *** onTuned *** input=" + id + " uri=" + u + " (+" + sinceTune() + "ms)");
        }
        @Override public void onEvent(String id, String type, Bundle args) {
            StringBuilder sb = new StringBuilder();
            if (args != null) for (String key : args.keySet()) sb.append(key).append('=').append(args.get(key)).append(' ');
            L("CB onEvent type=" + type + " " + sb);
        }
    }

    // ---------------------------------------------------------------- tests

    void startTests() {
        if (testsStarted) return;
        testsStarted = true;
        testsRunning = true;
        ui.removeCallbacks(permFallback);
        ui.removeCallbacks(tuneTimeout);
        new Thread(new Runnable() {
            @Override public void run() {
                final List<Target> found = new ArrayList<>();
                try {
                    runTests(found);
                } catch (Throwable e) {
                    L("TEST GENEL HATA: " + Log.getStackTraceString(e));
                }
                ui.post(new Runnable() {
                    @Override public void run() {
                        testsRunning = false;
                        targets.clear();
                        targets.addAll(found);
                        section("HEDEF LİSTESİ (" + targets.size() + ")");
                        for (int i = 0; i < targets.size(); i++) {
                            Target t = targets.get(i);
                            L((i + 1) + ") " + t.label + "  " + t.uri);
                        }
                        if (targets.isEmpty()) {
                            L("Hiç hedef yok, tune denenemiyor.");
                        } else {
                            L("İlk hedef otomatik deneniyor. CH+/CH- ile diğerlerini deneyin.");
                            tuneTo(0);
                        }
                    }
                });
            }
        }, "diag").start();
    }

    void runTests(List<Target> out) {
        PackageManager pm = getPackageManager();

        // ---- 0. Cihaz
        section("0) CİHAZ");
        L("Üretici=" + Build.MANUFACTURER + " Marka=" + Build.BRAND + " Model=" + Build.MODEL
                + " Cihaz=" + Build.DEVICE + " HW=" + Build.HARDWARE);
        L("SDK=" + Build.VERSION.SDK_INT + " Build=" + Build.DISPLAY);
        for (String f : new String[]{"android.software.live_tv", "android.software.leanback",
                "android.hardware.tv.tuner", "android.software.leanback_only"}) {
            L("feature " + f + " = " + pm.hasSystemFeature(f));
        }
        try {
            ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            L("RAM toplam=" + (mi.totalMem >> 20) + "MB boş=" + (mi.availMem >> 20) + "MB lowRam="
                    + am.isLowRamDevice() + " memoryClass=" + am.getMemoryClass() + "MB");
        } catch (Throwable e) { L("RAM bilgisi hata: " + e); }

        // ---- 1. Girişler
        section("1) TV GİRİŞLERİ (TvInputManager)");
        List<TvInputInfo> inputs = new ArrayList<>();
        if (tim == null) {
            L("TvInputManager = null! (TV_INPUT_SERVICE yok)");
        } else {
            try {
                inputs = tim.getTvInputList();
                L("getTvInputList(): " + inputs.size() + " giriş");
            } catch (Throwable e) { L("getTvInputList hata: " + e); }
            for (TvInputInfo ii : inputs) {
                String id = ii.getId();
                int st = -1;
                try { st = tim.getInputState(id); } catch (Throwable e) { L("  getInputState hata: " + e); }
                L("- " + id);
                L("    tip=" + typeName(ii.getType()) + " etiket='" + safeLabel(ii) + "' passthrough=" + ii.isPassthroughInput()
                        + " tunerCount=" + ii.getTunerCount() + " durum=" + stateName(st)
                        + " parent=" + ii.getParentId() + " hidden=" + ii.isHidden(this));
                try {
                    L("    servis=" + ii.getServiceInfo().packageName + "/" + ii.getServiceInfo().name);
                } catch (Throwable ignored) { }
                logIntent("    setupIntent", ii.createSetupIntent());
                logIntent("    settingsIntent", ii.createSettingsIntent());
            }
        }

        // ---- 2. İzinler
        section("2) İZİNLER");
        for (String p : new String[]{PERM_READ, PERM_WRITE, PERM_ALL}) {
            String lvl;
            try {
                PermissionInfo pi = pm.getPermissionInfo(p, 0);
                lvl = protName(pi.protectionLevel);
            } catch (Throwable e) { lvl = "tanımsız (" + e.getClass().getSimpleName() + ")"; }
            L(shortPerm(p) + ": " + (checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED ? "VERİLDİ" : "YOK")
                    + "  koruma=" + lvl);
        }

        // ---- 3. Kanallar
        section("3) KANAL TABLOSU (TvContract.Channels)");
        LinkedHashMap<Long, Target> chTargets = new LinkedHashMap<>();
        queryChannels(TvContract.Channels.CONTENT_URI, "TÜMÜ", chTargets);
        for (TvInputInfo ii : inputs) {
            if (ii.getType() == TvInputInfo.TYPE_TUNER || !ii.isPassthroughInput()) {
                queryChannels(TvContract.buildChannelsUriForInput(ii.getId()), ii.getId(), chTargets);
            }
        }
        try {
            Cursor c = getContentResolver().query(TvContract.Programs.CONTENT_URI, new String[]{"_id"}, null, null, null);
            L("Programs (EPG) satır sayısı: " + (c == null ? "cursor null" : String.valueOf(c.getCount())));
            if (c != null) c.close();
        } catch (Throwable e) { L("Programs sorgu hata: " + e); }
        out.addAll(chTargets.values());

        // ---- 4. Diğer sağlayıcılar / paketler
        section("4) ÜRETİCİ PAKETLERİ / SAĞLAYICILAR");
        scanPackages(pm);
        scanProviders(pm);
        logResolve("VIEW kanal/1", new Intent(Intent.ACTION_VIEW, TvContract.buildChannelUri(1)));
        logResolve("VIEW channels dir", new Intent(Intent.ACTION_VIEW, TvContract.Channels.CONTENT_URI));
        logResolve("SETUP_INPUTS", new Intent("android.media.tv.action.SETUP_INPUTS"));

        // ---- 5. Alternatifler
        section("5) ALTERNATİFLER");
        reflectProbe("createSession", "TvInputManager.createSession (@hide). SessionCallback soyut sınıf → "
                + "SDK ile uygulanamaz; TvView zaten aynı yolu kullanıyor.");
        reflectProbe("getHardwareList", "TvInputManager.getHardwareList (@SystemApi, TV_INPUT_HARDWARE izni ister)");
        if (tim != null) {
            try {
                Method m = TvInputManager.class.getMethod("getHardwareList");
                Object r = m.invoke(tim);
                L("  getHardwareList() çağrısı → " + r);
            } catch (Throwable e) {
                Throwable c = e.getCause() != null ? e.getCause() : e;
                L("  getHardwareList() çağrılamadı: " + c);
            }
        }

        // Tuner girişleri için passthrough ve "kör" kanal URI'leri; HDMI vb. kontrol amaçlı en sona.
        for (TvInputInfo ii : inputs) {
            if (ii.getType() == TvInputInfo.TYPE_TUNER || ii.getTunerCount() > 0) {
                out.add(new Target("TUNER passthrough " + shortId(ii.getId()), ii.getId(),
                        TvContract.buildChannelUriForPassthroughInput(ii.getId())));
            }
        }
        for (TvInputInfo ii : inputs) {
            if (ii.getType() == TvInputInfo.TYPE_TUNER || ii.getTunerCount() > 0) {
                out.add(new Target("TUNER kör kanal/1 " + shortId(ii.getId()), ii.getId(), TvContract.buildChannelUri(1)));
            }
        }
        for (TvInputInfo ii : inputs) {
            if (ii.isPassthroughInput()) {
                out.add(new Target("KONTROL passthrough " + typeName(ii.getType()) + " " + shortId(ii.getId()),
                        ii.getId(), TvContract.buildChannelUriForPassthroughInput(ii.getId())));
            }
        }
        L("Not: 'kör kanal/1' TvProvider'da olmayan bir kanal ID'si; TIS bunu kendi DB'sinden çözerse işe yarar, çoğunlukla yaramaz.");
        L("Not: HDMI/AV passthrough sadece TvView'in kendisinin çalıştığını doğrulamak içindir.");
    }

    void queryChannels(Uri uri, String label, Map<Long, Target> out) {
        L("Sorgu [" + shortId(label) + "] " + uri);
        Cursor c = null;
        try {
            c = getContentResolver().query(uri, null, null, null, null);
            if (c == null) { L("  → cursor NULL (sağlayıcı yok ya da erişim engellendi)"); return; }
            L("  → " + c.getCount() + " satır, " + c.getColumnCount() + " sütun");
            if (c.getCount() == 0) return;
            StringBuilder cols = new StringBuilder();
            for (String n : c.getColumnNames()) cols.append(n).append(',');
            L("  sütunlar: " + cols);
            int iId = c.getColumnIndex("_id"), iIn = c.getColumnIndex("input_id"),
                    iNum = c.getColumnIndex("display_number"), iName = c.getColumnIndex("display_name"),
                    iType = c.getColumnIndex("type"), iSvc = c.getColumnIndex("service_type"),
                    iBr = c.getColumnIndex("browsable");
            Map<String, Integer> perInput = new LinkedHashMap<>();
            int shown = 0;
            while (c.moveToNext()) {
                long id = iId >= 0 ? c.getLong(iId) : -1;
                String in = iIn >= 0 ? c.getString(iIn) : null;
                String num = iNum >= 0 ? c.getString(iNum) : "?";
                String name = iName >= 0 ? c.getString(iName) : "?";
                Integer cnt = perInput.get(in);
                perInput.put(in, cnt == null ? 1 : cnt + 1);
                if (shown < 40) {
                    L("  #" + id + " no=" + num + " '" + name + "' type=" + (iType >= 0 ? c.getString(iType) : "?")
                            + " svc=" + (iSvc >= 0 ? c.getString(iSvc) : "?")
                            + " br=" + (iBr >= 0 ? c.getString(iBr) : "?") + " in=" + shortId(in));
                    shown++;
                }
                if (id >= 0 && in != null && !out.containsKey(id) && out.size() < 500) {
                    out.put(id, new Target("KANAL " + num + " " + name, in, TvContract.buildChannelUri(id)));
                }
            }
            for (Map.Entry<String, Integer> e : perInput.entrySet()) L("  girişe göre: " + e.getKey() + " = " + e.getValue());
        } catch (SecurityException e) {
            L("  → SecurityException: " + e.getMessage());
        } catch (Throwable e) {
            L("  → HATA " + e.getClass().getSimpleName() + ": " + e.getMessage());
        } finally {
            if (c != null) c.close();
        }
    }

    void scanPackages(PackageManager pm) {
        List<PackageInfo> pkgs;
        try {
            pkgs = pm.getInstalledPackages(PackageManager.GET_ACTIVITIES | MATCH_DISABLED_COMPONENTS);
        } catch (Throwable e) {
            L("getInstalledPackages(aktivitelerle) hata: " + e + " → aktivitesiz tekrar");
            try { pkgs = pm.getInstalledPackages(MATCH_DISABLED_COMPONENTS); }
            catch (Throwable e2) { L("getInstalledPackages hata: " + e2); return; }
        }
        L("Toplam paket görünür: " + pkgs.size());
        for (PackageInfo p : pkgs) {
            if (!INTERESTING.matcher(p.packageName).matches()) continue;
            ApplicationInfo ai = p.applicationInfo;
            boolean sys = ai != null && (ai.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
            L("PKT " + p.packageName + " v" + p.versionName + (sys ? " [sistem]" : "")
                    + (ai != null && !ai.enabled ? " [DEVRE DIŞI]" : ""));
            if (p.activities == null) continue;
            int n = 0;
            for (ActivityInfo a : p.activities) {
                if (!a.exported) continue;
                if (n++ >= 12) { L("    …(daha fazla exported aktivite var)"); break; }
                L("    akt " + a.name.replace(p.packageName, "") + (a.enabled ? "" : " [kapalı]")
                        + (a.permission != null ? " izin=" + a.permission : ""));
            }
        }
    }

    void scanProviders(PackageManager pm) {
        List<ProviderInfo> provs;
        try {
            provs = pm.queryContentProviders(null, 0, MATCH_DISABLED_COMPONENTS);
        } catch (Throwable e) {
            L("queryContentProviders hata: " + e);
            return;
        }
        int probes = 0;
        for (ProviderInfo pi : provs) {
            String auth = pi.authority == null ? "" : pi.authority;
            if (!INTERESTING.matcher(auth + " " + pi.packageName).matches()) continue;
            L("PRV " + auth + " pkt=" + pi.packageName + " exported=" + pi.exported
                    + " okumaİzni=" + pi.readPermission);
            boolean readable = pi.exported && (pi.readPermission == null
                    || checkSelfPermission(pi.readPermission) == PackageManager.PERMISSION_GRANTED);
            if (readable && probes < 15 && !auth.equals(TvContract.AUTHORITY)) {
                probes++;
                String first = auth.split(";")[0];
                Cursor c = null;
                try {
                    c = getContentResolver().query(Uri.parse("content://" + first), null, null, null, null);
                    if (c == null) L("    kök sorgu → null");
                    else {
                        StringBuilder cols = new StringBuilder();
                        for (String n : c.getColumnNames()) cols.append(n).append(',');
                        L("    kök sorgu → " + c.getCount() + " satır, sütunlar: " + cols);
                    }
                } catch (Throwable e) {
                    L("    kök sorgu → " + e.getClass().getSimpleName() + ": " + e.getMessage());
                } finally {
                    if (c != null) c.close();
                }
            }
        }
    }

    void logIntent(String label, Intent i) {
        if (i == null) { L(label + " = yok"); return; }
        ComponentName cn = i.getComponent();
        L(label + " = " + (cn != null ? cn.flattenToShortString() : i.toString()));
    }

    void logResolve(String label, Intent i) {
        try {
            List<ResolveInfo> r = getPackageManager().queryIntentActivities(i, PackageManager.MATCH_ALL);
            if (r.isEmpty()) { L("Intent " + label + " → aktivite YOK"); return; }
            for (ResolveInfo ri : r) {
                L("Intent " + label + " → " + ri.activityInfo.packageName + "/" + ri.activityInfo.name);
            }
        } catch (Throwable e) { L("Intent " + label + " hata: " + e); }
    }

    void reflectProbe(String name, String note) {
        L(note);
        boolean found = false;
        try {
            for (Method m : TvInputManager.class.getDeclaredMethods()) {
                if (m.getName().equals(name)) { found = true; L("  yansıma: bulundu → " + m); }
            }
        } catch (Throwable e) { L("  yansıma hata: " + e); }
        if (!found) L("  yansıma: '" + name + "' görünmüyor (gizli API kısıtlaması ya da yok)");
    }

    // ---------------------------------------------------------------- helpers

    String safeLabel(TvInputInfo ii) {
        try { CharSequence s = ii.loadLabel(this); return s == null ? "" : s.toString(); }
        catch (Throwable e) { return "?"; }
    }

    static String shortId(String id) {
        if (id == null) return "null";
        int s = id.lastIndexOf('.');
        return s >= 0 && s < id.length() - 1 ? id.substring(s + 1) : id;
    }

    static String shortPerm(String p) { return p.substring(p.lastIndexOf('.') + 1); }

    static String typeName(int t) {
        switch (t) {
            case TvInputInfo.TYPE_TUNER: return "TUNER";
            case TvInputInfo.TYPE_OTHER: return "OTHER";
            case TvInputInfo.TYPE_COMPOSITE: return "COMPOSITE";
            case TvInputInfo.TYPE_SVIDEO: return "SVIDEO";
            case TvInputInfo.TYPE_SCART: return "SCART";
            case TvInputInfo.TYPE_COMPONENT: return "COMPONENT";
            case TvInputInfo.TYPE_VGA: return "VGA";
            case TvInputInfo.TYPE_DVI: return "DVI";
            case TvInputInfo.TYPE_HDMI: return "HDMI";
            case TvInputInfo.TYPE_DISPLAY_PORT: return "DP";
            default: return "tip" + t;
        }
    }

    static String stateName(int s) {
        switch (s) {
            case TvInputManager.INPUT_STATE_CONNECTED: return "0=BAĞLI";
            case TvInputManager.INPUT_STATE_CONNECTED_STANDBY: return "1=STANDBY";
            case TvInputManager.INPUT_STATE_DISCONNECTED: return "2=BAĞLI DEĞİL";
            default: return String.valueOf(s);
        }
    }

    static String protName(int lvl) {
        int base = lvl & PermissionInfo.PROTECTION_MASK_BASE;
        String b = base == PermissionInfo.PROTECTION_NORMAL ? "normal"
                : base == PermissionInfo.PROTECTION_DANGEROUS ? "dangerous"
                : base == PermissionInfo.PROTECTION_SIGNATURE ? "signature" : "base" + base;
        if ((lvl & PermissionInfo.PROTECTION_FLAG_PRIVILEGED) != 0) b += "|privileged";
        if ((lvl & PermissionInfo.PROTECTION_FLAG_SYSTEM) != 0) b += "|system";
        return b + " (0x" + Integer.toHexString(lvl) + ")";
    }
}
