# Cupped: kısa durum notu (yeni oturum buradan başlar)

Ayrıntılı geçmiş: docs/OTURUM_GECMISI.md (yalnızca gerekirse, grep ile oku; tamamını okuma).

## Proje
- Expo SDK 58 / RN, Türkçe arayüz. Sahip teknik değil, kısa ve sade Türkçe ister. iPhone + iPad + Android telefon kullanıyor.
- Dal: `claude/expo-setup-guide-9xz45k` (PR açma). Her push: test + lint + OTA yayını (`expo-update.yml`).
- Kontroller: `npx tsc --noEmit`, `CI=1 npx expo lint`, `npx vitest run` (~204 test).

## Dağıtım
- Güncelleme (OTA): kendi sunucumuz (Cloudflare Worker + GitHub `updates` dalı). `runtimeVersion` = fingerprint (platform başına): yerel kod değişince eski derlemeler güncelleme ALMAZ, yeni derleme kurulmalı.
- iPhone/iPad: Ad Hoc `adhoc.yml` (GitHub Intel Mac, ~50 dk) → https://cupped-updates.beratyapar4.workers.dev/install. Yeni cihaz: `register-device.yml`. TestFlight yolu var ama sahip kullanmıyor.
- Android: `android.yml` (~15 dk) → .../android. İmza: GitHub gizli değeri `ANDROID_SIGNING` (şifre:base64, sahipte yedekli); versionCode = run_number.
- `scripts/patchDeps.mjs` (postinstall): Xcode düzeltmesi + iPad alt menü yaması (react-native-screens 4.30.1 sabit; yama tutmazsa kurulum hata verir).

## Mimari notlar
- iPad: Apple alt menüsü (traitOverrides compact; çubuk 500pt ortalanmış, viewDidLayoutSubviews yaması). Android tablet (≥700dp): `SideBar.tsx` yan menü + `tabletOrientation.ts` yön kilidi açma. Telefon: iOS NativeTabs, Android `TabBar.tsx`.
- Geniş ekran: `src/lib/contentWidth.ts` (CONTENT_MAX 640, `usePagePad`, `useContentSize`).
- Logo: `LogoMark.tsx` (vektör; logo ve parmak izi halkaları sahibin isteğiyle ESKİ hâlinde kalacak). Rozetler eski PNG'ler (sahip yeniden yapacak). Özet slaytları ilk hâli.
- Widget: iOS `targets/widget`, Android `modules/cupped-widget` (gece yarısı alarmı var).

## Açık işler
- Platform denetimleri bitti (30 Kas). iPhone: klavye alanları düzeltildi. Android tablet: yan menü/içerik genişliği/yatay kartlar sağlam; katlanır ekranda yön kilidi ekran değişince yeniden ayarlanıyor. Bilinen küçük risk: yatayda sol kenarda çentik olan tablette yan menü içeriğe biraz binebilir (denenmedi).
- Cihazda doğrulanacak: iPad widget galerisi, Android bildirim simgesi, widget gece yarısı yenilemesi.
- Karar bekleyen: OTA kod imzalama, production kanalı, Android kesin saatli hatırlatma.
- Seri kurtarma (30 Kas): dün boşsa ana sayfada "Serini kurtar" kartı → /new?when=yesterday. Şimdilik herkese açık; sahibin briefindeki zorunlu abonelik gelince yalnız abonelere (abonelik henüz yok, RevenueCat planı YOL_HARITASI'nda).
- Abonelik (30 Kas): plan `docs/ABONELIK_PLANI.md`. Kod hazır ama kapalı (SUBSCRIPTION_LAUNCH null). Paywall: koyu espresso + krema altını renkler (sahip istedi), düzen ve animasyonlar aynı; kullanıcının son 4 haftalık duvarı sırayla dolar, sayılar yükselir, son fotoğraflar düşer, plan kartı yaylanır; sonra her şey durur (sahip "yapay zekâ animasyonu" istemiyor: sonsuz döngü/parıltı/degrade yok). Deneme bölümünde (Sürüm 5 dokunuş) "Abonelik önizlemesi" ile durumlar cihazda denenir. ASC ürünleri + RevenueCat uygulaması hazır (appl_ anahtarı purchases.ts'te). react-native-purchases 11.1.0 bağlandı, iOS derlemesi alındı. RevenueCat ürün/yetki/offering kurulu; 1 Ara cihazda satın al → Apple hesabı soruyor (ürünler yükleniyor). Kalan: sandbox hesabıyla tam alım testi (sahip şimdilik istemedi); Küçük İşletme onayı gelince RevenueCat'e tarih.
- OTA düzeltmesi (30 Kas): expo-update.yml'de `eas update:configure` app.json'ı değiştirip parmak izini bozuyordu; kendi sunucu adımı önce `git checkout -- app.json eas.json` yapıyor. Doğrulama: updates dalındaki runtime = derlemedeki (IPA EXUpdates.bundle/fingerprint, APK assets/fingerprint).
- iPad sekme çubuğu (30 Kas): ilk seçimde iki uca yayılma düzeltildi, sahip cihazda doğruladı (1 Ara).

## Derleme bekleyenler (sahip "derlemeyi gönder" demeden derleme başlatma)
- @sentry/react-native 8.28.1 (2 Ara, iOS + Android; config plugin YOK, kaynak haritası yüklenmez). DSN eklendi (3 Ara, sentry.io org cupped-o5, AB bölgesi; yalnız Error monitoring). Parmak izi değişti: telefonlardaki 2 Ara öğle derlemesi (3b9d243) 2077b64 sonrası güncellemeleri ALMAZ (3 Ara özet ekranı dahil); yeni derleme kurulmalı.
- Meta App ID eklendi (3 Ara, brand.ts). Sahibin yapacakları: Küçük İşletme onay tarihi, "derlemeyi gönder".
- Abonelik denetimi (1 Ara): düzeltildi: abone durumu telefonda saklanıyor (açılışta yanlış engel yok), satın alma/geri yükle hata mesajları ayrıldı, düğme altında fiyat + "otomatik yenilenir", geri yükle çift dokunma, planlar yüklenemezse "Yeniden dene", iPhone metinleri yalnız Apple. Sahip onayıyla (2 Ara): kurucu = yayından önce ≥5 fincan (FOUNDER_MIN_CUPS), azsa deneme yayın gününde başlar; seri kurtarma denemede açık kalır; deneme başlangıcı + son görülen zaman Anahtar Zinciri'nde (`trialGuard.ts`, expo-secure-store; saat geri alma/veri silme denemeyi sıfırlamaz).
- 2 Ara derlemesi (secure-store) iPhone + Android'e kuruldu, açılıyor. TestFlight otomatik derlemesi sahip isteğiyle açık kalıyor.
- Yayın hazırlığı (2 Ara): Ayarlar > Bize yaz (mailto, BRAND.supportEmail). Gizlilik metinlerine Sentry + RevenueCat eklendi (uygulama + docs/gizlilik.html). github.io sayfası büyük olasılıkla main'den yayınlanıyor: yayından önce main'e birleştir. App Store gizlilik etiketleri: Çökme verisi, Satın alma geçmişi, Kimlikler.

## Tanıtım filmi (3 Ara: BİTTİ)
- Final: `docs/tanitim/cupped-tanitim-filmi-FINAL.mp4` (1080x1920, 60 fps, 38 sn, -14 LUFS). Uygulama iki platformda YAYINLANDIKTAN sonra atılacak. Açıklamaya: "Ekranlar örnek verilerle hazırlandı."
- Kurallar ve akış: `docs/tanitim/FILM_PLANI.md` (sahte sayı/yorum, fiyat, tarih, "yapay zekâ", "yakında", "hesap yok" YOK; kapanış "Kahve günlüğün, damak kimliğin." + App Store · Google Play).
- Yeniden üretim: kaynak `docs/tanitim/arac/remotion/` (Launch2.tsx, three3d.tsx = 3B telefon, launch2_mix.py). Çalışma kopyası scratchpad/promo (kaybolursa: Remotion + @remotion/three + three + drei kur, public/ içine kartlar, scr/, rec/ (record.js hero, NORIPPLE=1), week.js ile özet ekranları, Mixkit 527 müzik). Render: `npx remotion render src/index.ts Launch2HQ out.mp4 --gl=swangle --crf=14 --x264-preset=slow` + chrome-headless-shell yolu; ~40 dk. 4K 60 fps ~3 saat (ekran kartı yok).
- Müzik: Mixkit 527 "Vocal Percussions" (120 BPM, vuruş 15 kare @30), kesintisiz; efektler Mixkit gerçek kayıt. Sentez ses YOK (sahip istemiyor). Ham sesler repoya konmaz.
- Remotion skill'leri `.claude/skills/` altında. tsconfig `docs/tanitim/arac` klasörünü hariç tutar.
- Eski deneme videoları ve müzik aday videoları silindi (3 Ara); yalnızca final duruyor.

## Ajan denetimi düzeltmeleri (3 Ara akşam, OTA)
- Hata avı (9 bulgu hepsi): deneme = yalnız trialStartedAt (fincan tarihi değil); trialGuard ileri saat sıçramasını (>2 gün) yok sayar; satın alma yoksa (Android) erişim 'off'; ana sayfa AppState ile yenilenir; Android story geçici dosyası 2 dk sonra silinir; özet paylaşımı duraklatmayı korur; özet mekan adı matchChain; kayıt yazıldıysa sonraki hata "kaydedilemedi" demez; new.tsx try/finally.
- UX (ilk kez kullanan ajanı, seçilenler): yıldızsız sonuçta ayrı açıklama, bildirim kartı 2. fincandan sonra, özette <3 fincanda yöntem/ev/mekan/keşif slaytı yok, kamera izni ekranında "Fotoğrafsız devam et". Sahibe sorulacak: formda "Kafe" seçeneği, puan/seviye anlatımı, saat ayarları tutarlılığı.

## Hesap ve giriş (3 Ara, planlandı)
- Plan: `docs/GIRIS_PLANI.md` (zorunlu giriş, Apple + Google, Supabase AB, fotoğraflar da yüklenir, yalnız toplu istatistik). Supabase projesi açıldı: https://nmncminwyykxtljeareb.supabase.co, publishable anahtar sb_publishable_P16lwaP1etRZwuKXXCS--A_FiFy-5GH (gizli değil). Şema: supabase/migrations/0001_hesap.sql (sahip SQL Editor ile çalıştıracak). Bu ortamdan supabase.co erişilemiyor. Apple: App ID yetkisi + Supabase Apple (Client ID com.perso1224.cupped) yapıldı. Android imza SHA-1: A1:42:F2:CE:55:DB:E5:E4:17:4D:C7:B8:4F:3B:8B:CC:49:4E:E9:16 (APK dan). docs.expo.dev bu ortamdan açılmıyor.

## Son uygulama değişikliği (3 Ara, OTA)
- Özet ekranı (`src/app/wrapped.tsx`): slayt ekranın altına uzanır, "Bu slaytı paylaş" slaytın üstünde havada (krem slaytta koyu). Paylaşılan görsel yine 9:16. Cihazda denenecek: iPhone + Android alt boşluk, iOS 26 cam düğme.
