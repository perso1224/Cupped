# Yayın günü kontrol listesi (Claude için; 11 Ara)

Sıra önemli. Her adımda sahibe kısa bilgi ver; derleme/gönderim sahibin "gönder" demesiyle başlar.

## 1. Kod (OTA öncesi, main'e)
- `src/lib/access.ts`: `SUBSCRIPTION_LAUNCH` = yayın günü (ISO, ör. `'2027-01-05T00:00:00+03:00'`). Kurucu üyeler (≥5 fincan) bu tarihten 1 yıl ücretsiz.
- `tr.premium.soon` ("Şimdilik Cupped tamamen ücretsiz") artık görünmemeli; satın alma açıkken gösterilmiyor, yine de kontrol et.
- Android Play aboneliği hazırsa `src/lib/purchases.ts` `ANDROID_API_KEY` (goog_...). Değilse Android herkese ücretsiz kalır (bilinçli).
- Testler: `npx tsc --noEmit`, `CI=1 npx expo lint`, `npx vitest run`, `npx jest`.

## 2. Mağaza derlemeleri (sahip onayıyla, ikisi aynı anda değil)
- iOS: Actions > "Expo'ya yayınla" > Run workflow > `ios_build` = açık (testflight profili, CUPPED_CHANNEL=production). Biter: App Store Connect'e yüklenir.
- Android: Actions > "Android derleme (APK)" > `store` = açık → Artifacts > `cupped-play-store` (.aab) → Play Console dahili test → üretim.
- Doğrulama: derlemedeki runtime (fingerprint) production kanalıyla hesaplanır; `updates` dalında `production/<runtime>` henüz yoksa ilk güncelleme için Actions > "Expo'ya yayınla" > `channel` = production.

## 3. App Store Connect (sahip)
- Sürüm 1.0 > Build: yeni mağaza derlemesini seç (eski 18'i kaldır).
- Notes: docs/APP_STORE.md "App Review notu" (İngilizce; "5 kez dokun" YOK).
- Ekran görüntüleri yüklü mü (6,9" iPhone; iPad destekleniyorsa 13" iPad).
- Taslak gönderim (Draft Submission): sürüm 1.0 + Cupped Premium grubu + Aylık + Yıllık → Submit for Review.
- "Manually release" seçili: onaydan sonra sahip yayın tarihini seçer.

## 4. Onaydan sonra
- Sandbox/gerçek satın alma testi (sahip, en sonda).
- Yayın: App Store Connect > Release this version.
- Mağazaya güncelleme gerekirse: `channel` = production ile yayınla (preview'a giden her push mağazaya GİTMEZ).
- Geri alma: Actions > "Güncellemeyi geri al" > `channel` seç.
