# TV Teşhis (Aşama 1)

Dijitsu / MT9216 / Android 11 TV için tuner teşhis APK'sı. Düz Android View + Java, kütüphane yok, ~30 KB.
Paket adı: `app.tvtuner.diag`. Ağ, arka plan servisi ve erişilebilirlik servisi kullanmaz.

**Durum:** Bulutta derlendi, imzalandı ve `apksigner verify` kontrolünden geçti. **Hiçbir cihazda ya da emülatörde çalıştırılmadı.**

## Kurulum

```
adb install -r -g tvdiag.apk
```

`-g` çalışma zamanı izinlerini (READ_EPG_DATA) kurulumda verir. AirHQ `-g` desteklemiyorsa:

```
adb shell pm grant app.tvtuner.diag com.android.providers.tv.permission.READ_EPG_DATA
adb shell am start -n app.tvtuner.diag/.MainActivity
```

## Ekranda ne var

- Sol %62: canlı log. Sağ taraf: TvView (görüntü varsa burada görünür).
- Sarı satır: o an denenen hedef. Görüntü gelirse "GÖRÜNTÜ VAR" yazar.
- Bölümler: 0 Cihaz, 1 TV girişleri, 2 İzinler (koruma seviyesiyle), 3 Kanal tablosu, 4 Üretici paketleri/sağlayıcıları, 5 Alternatifler, ardından HEDEF LİSTESİ.
- Testler bitince 1 numaralı hedef otomatik olarak açılır.

Hedef sırası: TvProvider kanalları → tuner passthrough URI → tuner "kör" `channel/1` → HDMI/AV passthrough (kontrol).
HDMI'da görüntü geliyor, tuner'da gelmiyorsa TvView çalışıyor, sorun kanal URI'sinde demektir.

## Kumanda

| Tuş | İşlev |
|---|---|
| CH+ / CH- / ▲ / ▼ | sonraki / önceki hedef |
| 0-9 | hedef numarası (1,5 sn bekler) |
| ◀ / ▶ | logu yukarı / aşağı kaydır |
| OK | logu gizle / göster (görüntüyü tam görmek için) |
| MENU / INFO / KIRMIZI | testleri baştan çalıştır |
| GERİ | çık (tuner serbest bırakılır) |

Basılan her tuşun kodu loga yazılır (Aşama 2 için kumanda kodlarını öğrenmiş oluruz).

## Log'u fotoğraf dışında almak

```
adb shell cat /sdcard/Android/data/app.tvtuner.diag/files/tvdiag-log.txt
adb logcat -d -s TVDIAG
```

## Faydalı adb komutları

```
# TV girişleri, oturumlar, hangi uygulama tuner'ı tutuyor
adb shell dumpsys tv_input

# Kanal tablosu (shell'in izni olup olmadığı belli değil, deneyin)
adb shell content query --uri content://android.media.tv/channel --projection _id:input_id:display_number:display_name
adb shell content query --uri content://android.media.tv/channel --where "input_id LIKE '%TunerInputService%'"

# TvProvider izinlerinin koruma seviyesi
adb shell dumpsys package com.android.providers.tv | grep -A3 -i "permission"
adb shell pm list permissions -f -g | grep -i -A4 epg

# Üretici paketleri ve TV oynatıcı aktiviteleri
adb shell pm list packages -f | grep -iE "mediatek|mtk|cvte|tv"
adb shell pm list packages -d            # devre dışı paketler
adb shell dumpsys package com.cvte.tv.launcher.fall | grep -iE "Activity|Provider" | head -50
adb shell cmd package query-activities -a android.intent.action.VIEW -d content://android.media.tv/channel/1

# Launcher.fall açıkken kanal izlerken hangi aktivite ön planda
adb shell dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity"
adb shell dumpsys activity top | head -30

# Canlı log: uygulama + TV giriş çerçevesi + MediaTek
adb logcat -c
adb logcat -v time TVDIAG:V TvView:V TvInputManager:V TvInputManagerService:V TvInputHal:V TunerInputService:V *:S
adb logcat -v time | grep -iE "TVDIAG|tvinput|tuner|mtk|mediatek|cvte|channel"

# Uygulamayı kaldır
adb uninstall app.tvtuner.diag
```

En değerli bilgi: launcher.fall'dan kanal izlerken `dumpsys tv_input` çıktısı (hangi input ve hangi channelUri ile oturum açılmış) ve `dumpsys activity top`.

## Derleme (bulut)

Google'ın SDK indirme sunucusuna (dl.google.com) bu ortamdan erişilemiyor, bu yüzden Gradle/AGP kullanılmadı.
`diag/build.sh` Ubuntu paketleriyle derler: `aapt` + API 23 `android.jar` (kaynaklar), `javac` + Maven Central'dan Robolectric `android-all` API 30 jar (sınıflar),
`dalvik-exchange` (dx), `zipalign`, `apksigner`. İmza anahtarı `diag/debug.keystore` (şifre `android`); güncellemeler aynı anahtarla yapılmalı ki `adb install -r` çalışsın.
