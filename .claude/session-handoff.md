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
- @sentry/react-native 8.28.1 (2 Ara, iOS + Android; config plugin YOK, kaynak haritası yüklenmez). `src/lib/crashReport.ts` DSN boş = kapalı; sahip sentry.io'da proje açıp DSN verecek (anlık güncellemeyle eklenir). Parmak izi değişti: yeni derleme kurulana kadar telefonlara güncelleme gitmez.
- Abonelik denetimi (1 Ara): düzeltildi: abone durumu telefonda saklanıyor (açılışta yanlış engel yok), satın alma/geri yükle hata mesajları ayrıldı, düğme altında fiyat + "otomatik yenilenir", geri yükle çift dokunma, planlar yüklenemezse "Yeniden dene", iPhone metinleri yalnız Apple. Sahip onayıyla (2 Ara): kurucu = yayından önce ≥5 fincan (FOUNDER_MIN_CUPS), azsa deneme yayın gününde başlar; seri kurtarma denemede açık kalır; deneme başlangıcı + son görülen zaman Anahtar Zinciri'nde (`trialGuard.ts`, expo-secure-store; saat geri alma/veri silme denemeyi sıfırlamaz).
- 2 Ara derlemesi (secure-store) iPhone + Android'e kuruldu, açılıyor. TestFlight otomatik derlemesi sahip isteğiyle açık kalıyor.
- Yayın hazırlığı (2 Ara): Ayarlar > Bize yaz (mailto, BRAND.supportEmail). Gizlilik metinlerine Sentry + RevenueCat eklendi (uygulama + docs/gizlilik.html). github.io sayfası büyük olasılıkla main'den yayınlanıyor: yayından önce main'e birleştir. App Store gizlilik etiketleri: Çökme verisi, Satın alma geçmişi, Kimlikler.
- Tanıtım videoları (2 Ara): 3 video hazır, `docs/tanitim/*.mp4` (1080x1920, sessiz; müziği sahip paylaşırken uygulamada ekler). Kayıt: web sürümü + sahte saatle kare kare 2x + sahne (başlık, sayaç, kapanış kartı "YAKINDA"); araçlar `docs/tanitim/arac/`. Fotoğrafsız akış kullanıldı; sahip fincan fotoğrafı/çekimi gönderirse yeniden üretilebilir. Ekranda web/Android tarzı alt menü görünüyor (iPhone'daki değil).
- Video v2 planı (2 Ara): reklam yönetmeni ajanı: kanca zayıf, telefon küçük, logo kartı döngüyü öldürüyor. Öneri: yeni kahraman video "Kahven seni ele veriyor" (damak tipi kartları, yorum CTA), telefon %80-90, logo kartı yerine küçük etiket, sonuç önce gösterilir. Remotion 4 scratchpad/promo'da kurulu (chrome-headless-shell yolu ile render çalışıyor). Sahip onayı bekleniyor.
- Ses (2 Ara): plan docs/tanitim/SES_PLANI.md. Yeni ortam "Cupped" (Mixkit/Pixabay izinli; Pixabay 403). Mixkit'ten 32 aday scratchpad/sfx/raw (numara→id: sfx/map.txt); dinleme videosu sahibe gönderildi, seçim bekleniyor. Ham sesler repoya KONMAZ (lisans: tek başına dağıtım yok).
- Kahraman video (2 Ara): docs/tanitim/kahraman/*.mp4 (C ana, B/A test, müziksiz, sessiz). Kaynak: docs/tanitim/arac/remotion (çalışma kopyası scratchpad/promo; kayıt rec/hero, kartlar uygulamadan 3x, ses mix.py). Sahip yorumu bekleniyor.
- Lansman filmi v3 (24 sn, Apple sadeliği, tek kanca 'Kahven seni ele veriyor', her cümle ≥2,5 sn): docs/tanitim/kahraman/0-lansman-filmi-24sn.mp4; kaynak arac/remotion/Film.tsx + film_mix.py. Sıradaki: sahibin yorumu, isteğe bağlı iPhone gerçek çekim.
- Video: Remotion resmî skill'leri .claude/skills/ altına eklendi (best-practices, markup, render, captions, docs). Yeni film yapısı: kolay kullanım → damak tipi → 2. özellik → haftalık özet.
- Film planı kesinleşti: docs/tanitim/FILM_PLANI.md (buradan sapma yok). Müzik adayları: docs/tanitim/muzik-adaylari.mp4 (Mixkit 1167,69,872,1141,738,1147,33,989,528,1077 sırasıyla 1-10).
- Tanıtım filmi v1 (40 sn, Mixkit 527 Vocal Percussions 120 BPM, vuruş=15 kare): docs/tanitim/cupped-tanitim-filmi-v1.mp4; kaynak arac/remotion/Launch.tsx + launch_mix.py. Sahibin yorumu bekleniyor.
- Tanıtım filmi v2 (38 sn, 3B telefon three.js, müzik kesintisiz, kart köşeleri saydam): docs/tanitim/cupped-tanitim-filmi-v2.mp4; kaynak arac/remotion/Launch2.tsx + three3d.tsx + launch2_mix.py. Render: --gl=swangle.
- Film v3: ortalama düzeltildi, 'Hesap yok' ve 'yakında' çıktı, çağrı 'App Store'dan indir' (yayın sonrası atılacak): docs/tanitim/cupped-tanitim-filmi-v3.mp4
- FİNAL: docs/tanitim/cupped-tanitim-filmi-final-1080p60.mp4 (1080x1920, 60 fps, 38 sn, -14 LUFS). Kaynak arac/remotion/Launch2.tsx (Launch2HQ = 60 fps). Açıklamaya: 'Ekranlar örnek verilerle hazırlandı.'
- Haftalık/aylık özet (wrapped.tsx): slayt ekranın altına uzanır, paylaş düğmesi slaytın üstünde havada (açık slaytta koyu). tsconfig docs/tanitim/arac'ı hariç tutar (OTA).
- FİNAL film: docs/tanitim/cupped-tanitim-filmi-FINAL.mp4 (1080x1920, 60 fps, 38 sn; iki platform kapanışı; yeni özet ekranıyla). Eski final silindi.
