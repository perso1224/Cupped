# Cupped: kısa durum notu (yeni oturum buradan başlar)

Ayrıntılı geçmiş: docs/OTURUM_GECMISI.md (yalnızca gerekirse, grep ile oku; tamamını okuma).

## OTONOM ÇALIŞMA (11 Ara, sahip birkaç saat yok; soru sorma, derleme BAŞLATMA)
Plan: 1) iki sonnet ajanı: (a) mantık hata avı (sync/auth/access/paywall/cupSave/trialGuard), (b) Türkçe metin + ekran tutarlılığı ('skor' kalıntıları, yazım). 2) Bulguları doğrula, düzelt, testler, branch + main (OTA preview, yalnız sahibin cihazları). 3) Zaman kalırsa: eksik testler, docs. Yerel (native) değişiklik YOK (derleme ister).
Durum: başladı.

## YAYIN ÖNCESİ EKSİKLER (8 Ara; bitince sil)
(Sahip 8 Ara: kullanıcı denemesi YOK; giriş isteğe bağlı KALIR; rozetler böyle kalır; iPhone denemeleri tamam dedi.)
1. Android denemeleri + Play Console geliştirici hesabı + Google Play aboneliği: 14 Ara haftası.
2. Abonelik: Küçük İşletme onayı bekleniyor; sandbox gerçek satın alma testi EN SONDA; çıkış günü SUBSCRIPTION_LAUNCH.
3. Mağaza (8 Ara hazırlandı, docs/APP_STORE.md): açıklamaya abonelik paragrafı, Play metinleri/tablo, docs/kosullar.html (Android ödeme ekranı bunu açar). KALAN: ekran görüntüleri (iPhone + Android, 14 Ara haftası), Play kapak görseli HAZIR (store/google-play-kapak.png), telif = 2026 Cupped (karar), ASC'de abonelik görünen adları + inceleme ekranı, ASC gizlilik etiketleri GİRİLDİ (8 Ara, 9 tür, APP_STORE.md tablosuyla aynı). App Compliance bakıldı: DSA tamam; Çin için 2 eksik (Security Assessment, AI içerik) - sahip Çin'i satıştan ÇIKARIYOR (8 Ara; ICP yok). ASC fiyat: Türkiye tabanlı, ücretsiz (8 Ara). Ülke: yalnız Türkiye ile çıkış (sahip kararı); İngilizce + tüm ülkeler çıkıştan sonraki ilk büyük iş (öneri, sahip onayı bekliyor). Ülke = yalnız Türkiye (Çin dahil diğerleri kapalı), Mac ve Vision Pro kapatıldı, kaydedildi (8 Ara). ASC abonelik (8 Ara): grup adları TR/EN tamam; aylık Ready for Review; yıllık 499,99 TL, ülke Türkiye, inceleme notu; iki plan da taslak gönderimde, 'Ready for Review'. Yayın günü taslağa grup + uygulama sürümü 1.0 eklenip gönderilecek. Sürüm 1.0 sayfası (8 Ara): tanıtım, açıklama, anahtar kelimeler, URL'ler, telif, inceleme notu GİRİLDİ; elle yayın seçili. App Information: ad 'Cupped' (sahip), alt başlık, Yemek ve İçecek + Yaşam Tarzı, yaş 4+, içerik hakları tamam. İsteğe bağlı ileride: App Store Server Notifications URL'si (RevenueCat). Build 18 eski: yayın günü mağaza derlemesiyle değiştir. Ekran görüntüleri 14 Ara haftası. Diğer ülke fiyatları plandan farklı (yıllık 9,99$ vs 24,99$), Türkiye dışı kapalı olduğu için önemsiz.
4. MAĞAZA KANALI KURULDU (8 Ara): app.config.js kanalı CUPPED_CHANNEL'dan alır (yoksa preview; preview parmak izi değişmedi). eas.json testflight/production profilleri CUPPED_CHANNEL=production (TestFlight derlemesi = App Store sürümü). Mağazaya güncelleme: Actions > Expo'ya yayınla > Run workflow > channel=production (push'lar hep preview). Android mağaza: android.yml > store=açık → .aab artifact (publish işi atlanır). rollback.yml artık kanal seçer (varsayılan preview; 11 Ara). Mağaza derlemesi henüz alınmadı (yayın öncesi alınacak).

## HATIRLAT: Android denemeleri (sahip 14 Ara haftası yapacak; o hafta oturum başında listeyi hatırlat)
1. Kurulum: son Android APK (.../android) kurulu mu, güncelleme geliyor mu (imzalı OTA).
2. Giriş: Google ile giriş, çıkış, yeniden giriş (fincanlar geri gelir), iPhone↔Android eşitleme, internetsiz kayıt, hesap silme.
3. Klavye: Ayarlar alt alanlarında klavye örtüyor mu.
4. Geri tuşu: geri yükleme ekranında uygulamayı kapatmamalı.
5. Tema: canlı tema değişimi (yeniden yüklemesiz).
6. Ana sayfa: kart döngüsü, seviye yazısı, yeni fincan simgesi, hızlı kayıt, uçak modunda açılış, "Serini kurtar".
7. Özet ekranı: alt boşluk ve "Bu slaytı paylaş" (story paylaşımı).
8. Bildirim simgesi; widget gece yarısı yenilemesi.
9. Tablet (varsa): yan menü, yatay ekran.

## Proje
- Expo SDK 58 / RN, Türkçe arayüz. Sahip teknik değil, kısa ve sade Türkçe ister. iPhone + iPad + Android telefon kullanıyor.
- Dal: `claude/expo-setup-guide-9xz45k`'da çalış (PR açma). YAYIN ARTIK `main`'den (5 Ara, sahip kararı): yayınlamak için `git push origin HEAD:main` (ileri sarma; sahip bu adıma izin verdi). main'e push: test + lint + OTA yayını (`expo-update.yml`). Derlemeleri elle `ref=main` ile başlat. İş akışı dosyası değişen commit'i main'e `[skip ci]` ile gönder (yoksa adhoc/android kendi dosyası değişince derleme başlatır).
- Kontroller: `npx tsc --noEmit`, `CI=1 npx expo lint`, `npx vitest run` (~295 test), `npx jest` (ekran, ~75 test; tüm ekranlar).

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

## Dış denetim önerileri (4 Ara, başka oturum; unutma)
- YAPILDI (4 Ara akşam, OTA): giriş isteğe bağlı (anket → 'Son adım: hesabın' + 'Şimdilik hesapsız devam et'; Ayarlar/ana sayfa kartı → /account), eşitleme kısmi (lastPulled, server_now RPC), 0002_guvenlik.sql yazıldı (sahip çalıştıracak).
- 0002 SQL çalıştırıldı, UPDATES_SIGNING_KEY eklendi. İMZA ÇALIŞIYOR (4 Ara 20:15 yayını: '20 manifest imzalandı'). Expo'ya yedek yayın adımı imza sertifikası yüzünden düşüyor (continue-on-error, zararsız; ileride adım kaldırılabilir).
- expo-update.yml: iOS derlemesi artık YALNIZ ELLE (workflow_dispatch ios_build=true), sahip kararı 4 Ara. Sırada bekleyen 265d31c derlemesi eski ayarla çalışabilir.
- KARAR (8 Ara): çıkış abonelikle; deneme bizim 14 gün (ilk fincandan, kart istemez; access.ts TRIAL_DAYS zaten böyle), sonra premium. Çıkış günü SUBSCRIPTION_LAUNCH tarihi girilecek. Bekleyen: zorunlu giriş → isteğe bağlı mı (Apple 5.1.1 riski); Android abonelik; kapsamı dondurup 20+ kişiyle deneme.
- Tema CANLI (4 Ara, OTA): theme.ts `export let colors/type/tint/isDark` + `themed(() => StyleSheet.create(...))` (modül düzeyinde renk okuyan her şey themed içinde olmalı) + ThemeScope (kök Stack screenLayout, sekme ekranları withThemeScope, TabBar/SideBar). Ayarlar ve telefon görünümü yeniden yüklemesiz. Değişince ekran içi yeniden kurulur (form yazısı kaybolabilir). Yazı girilen ekranlarda (/new, /onboarding, /login) telefon teması ekran kapanınca uygulanır (_layout FORM_ROUTES). Expo'ya yedek yayın adımı kaldırıldı.
- 5 Ara: skor adı 'Tadım Puanı' (tr.ts, widget metinleri, mağaza/README). Ekranlar bölündü: ana sayfa tahtası components/HomeBoard.tsx, fincan formu ayrıntı bölümü components/CupDetailFields.tsx (formStyles, KB_DONE). Web'de duman testi geçti.

## 7 uzman denetimi (5 Ara; ortalama 6.6) — YAPILANLAR ve KALANLAR
- YAPILDI (5 Ara, OTA): çıkışta taze eşitleme + hasUnsyncedCups doğrulaması; eşitleme loadEntriesForSync (okunamazsa hata; telefonda 0 fincan + known≥3 ise hesaptakiler silinmez, yeniden iner); 5 MB üstü fotoğraf küçültülür/atlanır (photoBytesForUpload); zincir: 'gloria'/'nero' takma adları kaldırıldı, Costa 'costa rica' istisnası; "Verilerimi sil" satırları deleted işaretler (diğer cihazlar da siler), fotoğraf silinemezse hesap/veri silme durur; eşitleme sonrası widget+hatırlatma yenilenir; FORM_ROUTES'a /match ve /settings; paylaşım linki BRAND.storeUrl = tanıtım sayfası (arkadaş kodu mesajı + iPhone görsel paylaşımı); APP_STORE.md gizlilik tablosu ve inceleme notu güncel, index.html; imzalama ayrı 'sign' işinde (npm yok).
- Apple jeton iptali (5 Ara): kod hazır (supabase/functions/quick-function, Supabase'de YÜKLÜ + 4 secret EKLİ; auth.ts revokeApple; Apple girişli kullanıcı hesabı silerken Face ID onayı). Apple anahtarı: Key ID GH68WD3934, Team ID 8SU4USQK9K (.p8 sahipte). Cihazda denenecek (Apple girişli deneme hesabını silerek).
- YAPILDI (5 Ara): tanıtım ekranı büyük yazıda kaydırılabilir (onboarding içerik ScrollView). OTA ile yayında.
- YAPILDI (5 Ara): kontrast (pasaport vize/damga yazıları koyu temada açık ton + turuncu yerine accentText, kafein uyarısı colors.danger, paywall faint 0.55, tertiary açık #9E968C / koyu #766B61). Testler: sync.test.ts (sahte Supabase), purchases.test.ts (sahte RevenueCat, require önbelleği), trialGuard.test.ts; 267 test. Bilinen sınır: saat >2 gün geri alınırsa deneme koruması işlemez (bilerek).
- YAPILDI (6 Ara, mimari): GERİ ALMA: Actions > 'Güncellemeyi geri al' (rollback.yml; updateManifest.mjs rollback: manifest.prev.json yeni id/tarihle yeniden yayın + imza; tekrar çalıştırmak ileri alır). storage.ts bölündü → src/lib/store/{queue,photos,profile,settingsStore,metrics}.ts (storage.ts hepsini yeniden dışa verir, içe aktarmalar aynı). new.tsx kamera adımı → components/CameraStep.tsx. Ölü kod silindi: levelFor/LEVELS, weeklyRecordBefore, set/consumeReturnRoute, themeScreenLayout, ENTITLEMENT.
- YAPILDI (6 Ara): ana sayfa 5 bilgi kartı → components/PromptCard.tsx; özet slaytları → components/WrappedSlide.tsx (wrapped.tsx 354 satır). EKRAN TESTLERİ: jest-expo + @testing-library/react-native 14 (render/fireEvent async, await gerekir), `npx jest` (src/__screens__/*.screen.tsx, setup.tsx; @jest/globals içe aktarımı). 21 ekran testi (tanıtım, kamera adımı, özet slaytları, PromptCard). expo-update.yml'de çalışıyor. devDependencies parmak izini değiştirmedi (yalnız package.json scripts ve yerel paketler etkiler); `npx expo install` bu ortamda çalışmıyor (api.expo.dev kapalı), npm ile sürüm sabitlendi.
- GÜVENLİK (6 Ara): 0003_sinirlar.sql (cups 32 KB, user_state 256 KB, 20.000 fincan) SAHİP ÇALIŞTIRDI. quick-function hata ayrıntısı gizleme kodu 7 Ara Supabase.e YÜKLENDİ (sahip deploy etti). Güvenlik değerlendirmesi 8/10.
- HATA DÜZELTMELERİ (6 Ara, derin inceleme): aynı hesapla yeniden girişte geri yükleme atlanıyordu (_layout prevUid ile sıfırlanır); geri yükleme başarısızsa 'Çıkış yap' (leaveBeforeRestore, veri silmez); 'bir tane daha' formunda dokunmadan Kapat soru sormaz (prefill); ayarlarda çıkış/hesap silme hataları gösterilir; kahve kontrolü catch; deneme süresi uygulama öne gelince yeniden hesaplanır. Ertelenen 3 küçük hata da düzeltildi (gece yarısı yenileme, hesap ekranı goBack, takma ad). Performans: weekStrip/scoreTrend tek geçiş; planMerge 5k'da ~150 → ~80 ms (stableStringify hızlandı, hash biçimi aynı; eski uygulamayla birebir test).
- 6 Ara akşam: Android geri tuşu geri yükleme ekranında kapatmaz; erişilebilirlik: seçim pencereleri (ChoiceSheet/InfoSheet) içindeki seçenekler ekran okuyucuda görünür oldu (arka plan tek öğe yapıyordu), duvar posteri tek resim olarak okunur, tanıtım seçenekleri radyo, geri yükleme duyurulur. Açık kalan (cihazda doğrulanmalı): Android'de Ayarlar alt alanlarında klavye örtmesi (settings KeyboardAvoidingView yok); widget gece yarısı alarmı yeniden başlatmada silinir (BOOT_COMPLETED yok, yerel derleme ister).
- 6 Ara gece (ilk kullanım deneyimi): internetsiz açılış en fazla 1,5 sn bekler (auth.ts zaman aşımı; supabase yenilemeyi 30 sn dener); fotoğraf form doldurulurken küçültülür (prepareShrink); küçük kopya arka planda. Ana sayfa/profil hesapları 2-6 kat hızlı (palate/progress/home/insights; perfEquivalence.test.ts eski uygulamayla birebir). sortedByDate girdiyi döndürebilir: sonucu değiştirme.
- 7 Ara: ana sayfa kartları sonsuz döngü (son karttan ileri → ilk kart kayarak gelir; 6e52ec3, yayında).
- 7 Ara: CupGauge yeniden çizildi (tabak, ince çizgi; yayında). Uygulama simgesi incelendi: icon.png zaten kusursuz (vektörden 8x yeniden çizim farkı 0,25/255), değişiklik yok; sahip logoyu değiştirmek istemiyor. İstenirse 'A' seçeneği (daha havadar halkalar) LogoMark + assets tek seferde güncellenebilir (derleme ister).
- Cihazda (7 Ara, iPhone): uçak modunda açılış hızlı, hızlı kayıt çalışıyor, yeni fincan simgesi iyi. Seviye yazısı geldi. KALAN: Android ayarlarda klavye.
- PUAN KARARI (7 Ara): yalnız seviye sayısız (adı + "sıradaki: X", çubuk kaldı; kahve puanı/kalan puan yazısı yok). Tadım Puanı, yıldız, haftalık skor aynen kaldı.
- YAPILDI (8 Ara): ödeme ekranı maddeleri artık yeni fincan kaydını satıyor (sınırsız fincan, seri, damak tipi, duvar dolar) + "abone olmasan da geçmiş fincanların, duvarın ve yedeğin hep senin" notu.

## TestFlight (5 Ara) — APPLE HESAP HATASI, destek bekleniyor
- Dış gruba gönderim API ile de 422 ENTITY_UNPROCESSABLE "error processing your request"; davet e-postaları gitmiyor. Tüm Test Information, iletişim, şifreleme beyanı dolu (doğrulandı). Derleme 24 'cup' dış grubuna eklendi.
- Teşhis: Eki-Kas 2026 yeni hesaplarda bilinen Apple arka uç hatası (takım beta sözleşmesi kaydı eksik, BETA_CONTRACT_MISSING); düzeltmeyi yalnız Apple mühendisi yapıyor (forum 857429, 857572, 814565). Sahip destek talebine ekleyecek. DSA 'In Review' (25 Kas'tan beri) TestFlight'ı engellemiyor (Apple belgesi).
- 8 Ara yeniden denendi: derleme 24 'cup' grubunda, test bilgileri güncel; API yine 422, web'de Submit for Review düğmesi hiç yok. Apple desteği bekleniyor. 9 Ara: Apple yanıtladı, vaka 103022674801 üst ekibe (senior administration) aktarıldı; onlar dönecek. 9 Ara akşam sahip vakaya ek yazdı: internal gruba da davet gelmiyor (admin olmasına rağmen) + DSA vakası numarası. 8 Ara akşam ASC sitesi+uygulaması 'something went wrong / No Apps' (Apple kesintisi sanıldı).
- DSA (9 Ara): Apple adres belgesi istedi (vaka 103024177018, yükleme linki 7 gün geçerli ~16 Ara). 9 Ara: e-Devlet Yerleşim Yeri belgesi + İngilizce çeviri yüklendi, Stephan'a cevap verildi. 10 Ara: Apple DSA'yı ONAYLADI (bilgiler AB'de yayında). BİTTİ.
- Araç: `testflight-external.yml` (elle, ref=main) + scripts/ascBeta.mjs: son derlemeyi dış gruplara ekler, incelemeye gönderir, Apple'ın gerçek hata mesajını yazar (kişisel bilgi yazmaz; depo herkese açık). Apple düzeltince bunu çalıştır.
- Öneri: deneme Android APK linki + birkaç iPhone Ad Hoc (register-device) ile başlasın.

## Derleme bekleyenler (sahip "derlemeyi gönder" demeden derleme başlatma)
- 7 Ara DERLEME TAMAM (bd5808d; iPhone adhoc + Android ikisi de başarılı): iPad sekme çubuğu sola kayma (patchDeps KVO), widget metinleri 'tadım puanı', Android widget BOOT_COMPLETED/MY_PACKAGE_REPLACED. Cihazda denenecek: iPad sekme geçişleri, Android yeniden başlatma sonrası widget.
- Öneri (6 Ara, sahip onayı gerekmez, bir sonraki derlemeyle): fotoğraflar için expo-image (disk önbelleği, akıcı liste; CupRow, CupDetail, wall, ShareCard). 
- KURAL: targets/, modules/, app.json, package.json, scripts/patchDeps.mjs değişirse parmak izi değişir → derleme olmadan güncelleme gitmez. Kurulu sürüm runtime: ios ecffe5e / android 021457b (b12768d).
- OTA KOD İMZALAMA: DERLEME TAMAM 4 Ara (b12768d; iPhone Ad Hoc + Android, imzalı + canlı tema). certs/certificate.pem artık depoda (.gitignore istisnası; eksikti, derleme düşüyordu). Android ilk denemede Gradle foojay eklentisi inmedi (geçici), yeniden çalıştırınca geçti. Cihazda denenecek. Eski not: app.json updates.codeSigningCertificate ./certs/certificate.pem (keyid main). Altyapı (signManifests.mjs, worker expo-signature) yayında. DERLEMEDEN ÖNCE sahip GitHub gizli değeri UPDATES_SIGNING_KEY'i eklemeli (özel anahtar sahipte); yoksa imzalı derlemeye güncelleme gitmez.
- HESAP/GİRİŞ: 4 Ara 6dc0d8f derlemesi iPhone + Android TAMAMLANDI (kurulum ve cihaz denemesi bekleniyor). expo-apple-authentication, @react-native-google-signin/google-signin 17, @supabase/supabase-js, expo-crypto; app.json usesAppleSignIn + iosUrlScheme. Kod: src/lib/{supabase,auth,sync,syncMerge}.ts, src/app/login.tsx, components/RestoreScreen.tsx, _layout kapıları (giriş → hesaptan geri yükleme → tanıtım), Ayarlar > Hesap (çıkış, hesabı sil; "Verilerimi sil" hesaptan da siler). Gizlilik metni + docs/gizlilik.html güncellendi. Denenecek: yeni kurulum, mevcut kullanıcı girişi (fincanlar yüklenir), sil-yeniden kur, iPhone↔Android eşitleme, internetsiz kayıt, çıkış, hesap silme. İlk açılış sırası (sahip, 4 Ara): anket (onboarding, cevaplar girişe kadar src/lib/survey.ts'te; karşılama sayfasında 'Zaten hesabım var') → giriş → hesaptan geri yükleme (hesapta profil varsa anket atılır) → ana sayfada ekran üstü ipuçları (components/Tour.tsx; seri, hafta, ilk fincan kartı, menü) → ilk fincan. Kalan: App Store gizlilik etiketleri + Play veri formu (docs/APP_STORE.md), Android'de Apple girişi (2. aşama), web'de giriş yok.
- (boş) 3 Ara f72b224 derlemesi (Sentry DSN, Meta App ID, özet ekranı, Bize yaz) iPhone + Android tamamlandı. Sonraki derleme: hesap/giriş (Apple + Google + Supabase) yerel kodu.
- Abonelik/deneme koruması notları: trialGuard.ts (Anahtar Zinciri), FOUNDER_MIN_CUPS, sandbox tam alım testi bekliyor; Küçük İşletme onayı bekleniyor.

## Tanıtım filmi (BİTTİ)
- 5 Ara: film, plan ve Remotion kaynağı + Remotion skill'leri ayrı gizli depoya taşındı: perso1224/Video (README orada). Uygulama iki platformda yayınlandıktan sonra paylaşılacak.

## Ajan denetimi düzeltmeleri (3 Ara akşam, OTA)
- Hata avı (9 bulgu hepsi): deneme = yalnız trialStartedAt (fincan tarihi değil); trialGuard ileri saat sıçramasını (>2 gün) yok sayar; satın alma yoksa (Android) erişim 'off'; ana sayfa AppState ile yenilenir; Android story geçici dosyası 2 dk sonra silinir; özet paylaşımı duraklatmayı korur; özet mekan adı matchChain; kayıt yazıldıysa sonraki hata "kaydedilemedi" demez; new.tsx try/finally.
- UX (ilk kez kullanan ajanı, seçilenler): yıldızsız sonuçta ayrı açıklama, bildirim kartı 2. fincandan sonra, özette <3 fincanda yöntem/ev/mekan/keşif slaytı yok, kamera izni ekranında "Fotoğrafsız devam et". Sahibe sorulacak: formda "Kafe" seçeneği, puan/seviye anlatımı, saat ayarları tutarlılığı.

## Hesap ve giriş (3-4 Ara, kuruldu)
- Plan: `docs/GIRIS_PLANI.md` (giriş 4 Ara'dan beri İSTEĞE BAĞLI, Apple + Google, Supabase AB, fotoğraflar da yüklenir, yalnız toplu istatistik). Supabase projesi açıldı: https://nmncminwyykxtljeareb.supabase.co, publishable anahtar sb_publishable_P16lwaP1etRZwuKXXCS--A_FiFy-5GH (gizli değil). Şema: supabase/migrations/0001_hesap.sql + 0002_guvenlik.sql (ikisi de çalıştırıldı). Bu ortamdan supabase.co erişilemiyor. Apple: App ID yetkisi + Supabase Apple (Client ID com.perso1224.cupped) yapıldı. Android imza SHA-1: A1:42:F2:CE:55:DB:E5:E4:17:4D:C7:B8:4F:3B:8B:CC:49:4E:E9:16 (APK dan). Google Cloud projesi 'Cupped' yayında (In production). Google OAuth: web 250110347197-hgsm7n377b72kqk71t28t769tktr9lhv.apps.googleusercontent.com, ios 250110347197-12ke64693ms2qg5clk957knp0fmcg875.apps.googleusercontent.com (Android istemcisi SHA-1 ile oluşturuldu). docs.expo.dev bu ortamdan açılmıyor.

## Son uygulama değişikliği (3 Ara, OTA)
- Özet ekranı (`src/app/wrapped.tsx`): slayt ekranın altına uzanır, "Bu slaytı paylaş" slaytın üstünde havada (krem slaytta koyu). Paylaşılan görsel yine 9:16. Cihazda denenecek: iPhone + Android alt boşluk, iOS 26 cam düğme.

## Sıradaki adım (5 Ara)
- Sahip kararı bekleyen: deneme başlangıcı (Android + Ad Hoc iPhone), ücretsiz deneme türü, Android abonelik, puan sistemlerini sadeleştirme, Android kesin saatli hatırlatma.
- Sahibin yapacakları: cihaz denemeleri (giriş/çıkış/eşitleme, canlı tema, Apple ile hesap silme), destek e-postası, Apple talebine beta sözleşmesi cümlesi, rozet resimleri.
- Bekleyen derleme yok (widget metni değişikliği bir sonraki derlemeyle).
