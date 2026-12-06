# Cupped

Kahve günlüğü: fincanını kaydet, tadım puanını ve damak tipini gör, haftalık özetini paylaş. Türkçe arayüz; iPhone, iPad ve Android.

## Teknik özet

- **Expo SDK 58 / React Native**, Expo Router (`src/app/` ekranlar, `_layout.tsx` gezinme). TypeScript `strict`.
- **Veri:** önce telefonda (`src/lib/storage.ts` + `src/lib/store/`: fotoğraf, profil, ayar, ölçüm; fincan dosyaları `entryStore.ts`). Hesap **isteğe bağlı**: Apple ya da Google ile giriş yapılırsa fincanlar, fotoğraflar ve profil Supabase'e (AB, Frankfurt) eşitlenir (`src/lib/sync.ts`, `syncMerge.ts`, `auth.ts`). Şema ve erişim kuralları: `supabase/migrations/`.
- **Abonelik:** RevenueCat (`src/lib/purchases.ts`, `access.ts`); şimdilik kapalı (`SUBSCRIPTION_LAUNCH = null`).
- **Hata raporu:** Sentry (`src/lib/crashReport.ts`).
- **Widget:** iOS `targets/widget`, Android `modules/cupped-widget`.
- `ios/` ve `android/` klasörleri yok: derlemede üretilir (Continuous Native Generation). Yerel ayarlar `app.json` ve `plugins/`.

## Komutlar

```bash
npm install
npx expo start          # geliştirme sunucusu
npx tsc --noEmit        # tip kontrolü
CI=1 npx expo lint      # lint
npx vitest run          # mantık testleri (src/lib, scripts)
npx jest                # ekran testleri (src/__screens__)
```

Yeni paket: `npx expo install <paket>`.

## Dağıtım

- **Anlık güncelleme (OTA):** `main`'e her push'ta `.github/workflows/expo-update.yml` tüm testleri çalıştırır, güncellemeyi imzalar ve kendi sunucumuzdan (`updates-server/`, Cloudflare Worker + `updates` dalı) yayınlar. Sürüm, yerel kodun parmak izine (fingerprint) bağlıdır: yerel kod değişince yeni derleme gerekir.
- **Geri alma:** Actions → "Güncellemeyi geri al" (`rollback.yml`): telefonlar bir önceki güncellemeye döner; tekrar çalıştırmak ileri alır.
- **iPhone/iPad:** `adhoc.yml` (Ad Hoc, kayıtlı cihazlar). **Android:** `android.yml` (APK).
- Ayrıntı: `docs/TESTFLIGHT.md`, `docs/APP_STORE.md`.

## Belgeler

| Dosya | İçerik |
|---|---|
| `docs/YOL_HARITASI.md` | Yapılanlar ve sıradakiler |
| `docs/GIRIS_PLANI.md` | Hesap, eşitleme, gizlilik |
| `docs/ABONELIK_PLANI.md` | Abonelik kuralları |
| `docs/APP_STORE.md` | Mağaza metinleri ve gizlilik etiketleri |
| `docs/gizlilik.html` | Gizlilik politikası (GitHub Pages) |
| `docs/OTURUM_GECMISI.md` | Ayrıntılı geliştirme geçmişi |
| `docs/TESTFLIGHT.md` | TestFlight kurulumu |
| `docs/arsiv/` | Eski raporlar (denetim, test, gece raporları) |
