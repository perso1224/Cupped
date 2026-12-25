# Yayın günü kontrol listesi (Claude için; 11 Ara)

Sıra önemli. Her adımda sahibe kısa bilgi ver; derleme/gönderim sahibin "gönder" demesiyle başlar.

**Yayın ücretsiz (sahip kararı, 17 Ara).** Abonelik adımları en altta, ayrı bölümde; yayın günü YAPILMAZ.

## 0. Yayından önce
- Google Play: yeni kişisel hesapta üretime çıkmadan önce kapalı test şartı var (12 kişi, kesintisiz 14 gün). Dahili test bu şartı karşılamaz. Android yayını bu yüzden iPhone'dan sonra gelir.
- Gizlilik sayfası (docs/gizlilik.html, docs/en/privacy.html) main'de güncel mi: fotoğraflar Cloudflare (AB) yazmalı.

- Google Play uygulamayı kendi anahtarıyla yeniden imzalar: Play Console > Uygulama bütünlüğü'ndeki SHA-1, Google Cloud'daki Android giriş istemcisine eklenmeli; yoksa mağazadan inen uygulamada Google ile giriş çalışmaz.
- App Store Connect'teki taslak gönderimde Cupped Premium grubu ve abonelikler varsa çıkar.

## 1. Kod (OTA öncesi, main'e)
- `src/lib/access.ts`: `SUBSCRIPTION_LAUNCH` **null** kalır (her şey ücretsiz).
- Testler: `npx tsc --noEmit`, `CI=1 npx expo lint`, `npx vitest run`, `npx jest`.

## 2. Mağaza derlemeleri (sahip onayıyla, ikisi aynı anda değil)
- iOS: Actions > "Expo'ya yayınla" > Run workflow > `ios_build` = açık (testflight profili, CUPPED_CHANNEL=production). Biter: App Store Connect'e yüklenir.
- Android: Actions > "Android derleme (APK)" > `store` = açık → Artifacts > `cupped-play-store` (.aab) → Play Console kapalı test (12 kişi, 14 gün) → üretim başvurusu.
- Doğrulama: derlemedeki runtime (fingerprint) production kanalıyla hesaplanır; `updates` dalında `production/<runtime>` henüz yoksa ilk güncelleme için Actions > "Expo'ya yayınla" > `channel` = production.
- **Temel sürüm:** mağaza derlemesinin aynı commit'i bir kez `channel` = production ile yayınlanır. Yapılmazsa ilk mağaza güncellemesi geri alınamaz (araç "önceki güncelleme yok" der; 23 Ara'da kopyada denendi).

## 3. App Store Connect (sahip)
- Sürüm 1.0 > Build: yeni mağaza derlemesini seç (eski 18'i kaldır).
- Notes: docs/APP_STORE.md "App Review notu" (İngilizce; "5 kez dokun" YOK).
- Ekran görüntüleri yüklü mü (6,9" iPhone ve 13" iPad: `store/ekran-goruntuleri/`).
- Taslak gönderim (Draft Submission): yalnız sürüm 1.0 → Submit for Review. Cupped Premium grubu ve abonelikler gönderime EKLENMEZ.
- "Manually release" seçili: onaydan sonra sahip yayın tarihini seçer.

## 4. Onaydan sonra
- Yayın: App Store Connect > Release this version.
- `docs/index.html` ve `docs/en/index.html` içindeki "Yakında / Coming soon" yazısını mağaza bağlantılarıyla değiştir (Android henüz çıkmadıysa yalnız App Store).
- Mağazaya güncelleme gerekirse: `channel` = production ile yayınla (preview'a giden her push mağazaya GİTMEZ).
- Geri alma (hesaplama kısmı 23 Ara'da gerçek dosyaların kopyasında denendi; Actions akışı hiç çalıştırılmadı): Actions > "Güncellemeyi geri al" > `channel` seç.

## 5. Sonra: abonelik açılacağı gün (sahip "aç" deyince; bkz. docs/ABONELIK_PLANI.md)
- RevenueCat abonelik kapalıyken başlamaz (`src/lib/purchases.ts`); `SUBSCRIPTION_LAUNCH` yazılınca kendiliğinden açılır.
- `SUBSCRIPTION_LAUNCH` = açılış günü (ISO, ör. `'2027-06-01T00:00:00+03:00'`). Kurucu üyeler (≥5 fincan) bu tarihten 1 yıl ücretsiz.
- `tr.premium.soon` ("Şimdilik Cupped tamamen ücretsiz") artık görünmemeli.
- Android Play aboneliği hazırsa `src/lib/purchases.ts` `ANDROID_API_KEY` (goog_...). Değilse Android herkese ücretsiz kalır.
- App Store Connect: yeni sürümle birlikte Cupped Premium grubu + Aylık + Yıllık gönderilir. Mağaza metnine abonelik paragrafı geri eklenir.
- Sandbox/gerçek satın alma testi (sahip).
- Damak Uyumu web sayfası: mağaza bağlantılarını `src/web/matchPage.ts` içindeki `STORES`'a yaz, `node scripts/buildMatchPage.mjs` çalıştır, `docs/uyum.js` ile birlikte gönder.
