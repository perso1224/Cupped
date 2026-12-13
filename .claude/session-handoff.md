# Cupped: durum notu (yeni oturum buradan başlar) — 12 Ara 2026 yeniden yazıldı

Ayrıntılı geçmiş: docs/OTURUM_GECMISI.md (yalnızca gerekirse, grep ile oku). Yayın günü adımları: docs/YAYIN_GUNU.md. Mağaza metinleri ve form cevapları: docs/APP_STORE.md. Abonelik planı: docs/ABONELIK_PLANI.md.

## 0. Yeni oturumda ilk iş
- 14 Ara haftasıysa: sahibe "Android denemeleri" listesini (bölüm 5) hatırlat; Play Console hesabı + Android abonelik + ekran görüntüleri o hafta.
- Sahip kısa, sade Türkçe ister; uzun yazınca "çok uzun yazdın" der. Az soru, öneriyle git.
- Derleme BAŞLATMA (sahip "derlemeyi gönder" demeden). Native değişiklik main'e gitmez (bkz. bölüm 6).
- Aynı anda başka bir oturum metin/emoji sadeleştirmesi yapıyor olabilir (12 Ara): metin dosyalarında çakışma riskine dikkat; önce `git pull`.

## 1. Genel durum (12 Ara)
- Uygulama hazır; iPhone/iPad/Android'de çalışıyor, güncellemeler (OTA) telefonlara gidiyor. Son yayın: main 41253b9 (Wall damak tipi düzeltmesi). Kurulu derleme runtime: ios ab0f7e3 / android c8ee6be (7 Ara derlemesi). 12 Ara: yeni derleme gönderildi (yama + expo-image), yeni runtime ios 81cca8b / android 2a07122 (22:25 üçüncü deneme; AppIntent başlığı sabit Türkçe kalmalı) — eski kurulumlara OTA artık GİTMEZ, yeni derleme kurulmalı.
- Dil: Türkçe + İngilizce AÇIK (12 Ara). Telefon dili tr olmayan İngilizce görür. Widget yazıları ve izin pencereleri hâlâ Türkçe (bekleyen yama, bölüm 6).
- App Store: sayfa TR + EN hazır, 174 ülke açık (Çin kapalı), fiyatlar ayarlı, Küçük İşletme %15 ONAYLI, DSA ONAYLI. Eksik: ekran görüntüleri + mağaza derlemesi + gönderim.
- Google Play: metinler ve kapak görseli hazır; geliştirici hesabı YOK (14 Ara haftası).
- Supabase: 0001-0004 SQL çalıştırıldı; quick-function (Apple jeton iptali) güncel kod yüklü (yalnız giriş yapmış Apple kullanıcısı çağırabilir).
- Testler: vitest 376 + jest 94 geçiyor.

## 2. Yayına kadar kalanlar (sıralı)
1. 14 Ara haftası (sahip): Android denemeleri (bölüm 5), Google Play geliştirici hesabı, Play'de abonelik ürünleri, iPhone + Android ekran görüntüleri.
2. Android abonelik (Play hesabı açılınca): RevenueCat Android uygulaması + `goog_` anahtarı → `src/lib/purchases.ts` ANDROID_API_KEY (OTA yeter). Adımlar docs/ABONELIK_PLANI.md sonunda. Anahtar boşken Android'de herkes ücretsiz.
3. Yayından hemen önce (Claude): bekleyen yamayı uygula + mağaza derlemeleri (iOS: expo-update.yml ios_build=true → TestFlight/App Store, production kanalı; Android: android.yml store=true → .aab). `SUBSCRIPTION_LAUNCH` (src/lib/access.ts) yayın tarihi. Kontrol listesi docs/YAYIN_GUNU.md.
4. Sahip: gerçek satın alma testi (sandbox hesabı; en sonda), App Store Connect'te sürüm 1.0'a yeni derlemeyi seç (eski build 18'i kaldır), taslak gönderime (Draft Submission) Cupped Premium grubu + sürüm 1.0 ekle → Submit for Review. "Manually release" seçili.
5. Apple: TestFlight hatası (bölüm 7) — yayını engellemiyor.

## 3. Sahip kararları (değiştirme)
- Abonelik: 14 gün ücretsiz deneme ilk fincandan (kart istemez), sonra yalnız YENİ fincan eklemek Premium; geçmiş/duvar/yedek ücretsiz. Fiyat: TR 79,99/499,99 TL; ABD 3,99/24,99 $; diğer 172 ülke Apple eşdeğeri. Kurucu üye: yayından önce ≥5 fincan → 1 yıl ücretsiz (geçmiş tarihli fincanla kandırılabilir; risk kabul).
- Giriş isteğe bağlı (Apple/Google). Kullanıcı denemesi (10-20 kişi) YAPILMAYACAK.
- App Store adı TR: "Cupped"; EN: "Cupped: Coffee Diary" ("Cupped" ve "Cupped: Coffee Journal" başka hesapta). Telif "2026 Cupped". Kategori Yemek ve İçecek + Yaşam Tarzı, yaş 4+. Mac ve Vision Pro kapalı. Çin kapalı (ICP yok).
- Puan: "Tadım Puanı" + yıldız; seviye yalnız adıyla (sayı yok). Logo/ikon ESKİ hâliyle kalır. Rozetler ŞİMDİLİK KALSIN (başka oturum denetimi: görsel AI kokusunun kaynağı rozetler 9/10; öneri vize damgası üslubunda kodla çizim — sahip ileride karar verecek).
- iOS derlemesi yalnız elle. Yayın main'den: `git push origin HEAD:main` (sahip izinli).

## 4. Çalışma kuralları (teknik)
- Dal: `claude/expo-setup-guide-9xz45k` (PR açma). Yayın: main'e push → expo-update.yml (test + lint + OTA preview). İş akışı dosyası değişen commit'i `[skip ci]` ile gönder (adhoc/android kendi dosyası değişince derleme başlatır). `[skip ci]` ile giden kod değişikliği OTA'ya gitmez: gerekirse Actions > "Expo'ya yayınla" elle (channel=preview).
- Kontroller: `npx tsc --noEmit`, `CI=1 npx expo lint`, `npx vitest run`, `npx jest`.
- PARMAK İZİ KURALI: targets/, modules/, app.json, package.json (scripts/bağımlılık), scripts/patchDeps.mjs değişirse runtime değişir → kurulu telefonlara güncelleme GİTMEZ. Bu tür değişiklikler `docs/derleme-bekleyen/*.patch` olarak bekletilir, derlemeden hemen önce uygulanır. Kontrol: `npx expo-updates runtimeversion:resolve --platform ios` = ab0f7e3….
- app.config.js: kanal CUPPED_CHANNEL'dan (yoksa preview). Mağaza derlemesi production kanalı; mağazaya OTA yalnız elle (expo-update channel=production). Geri alma: Actions > "Güncellemeyi geri al" (kanal seçilir).
- i18n: `src/i18n/tr.ts` (trTR + `Strings` tipi), `en.ts` (tsc denetimli), `enData.ts` (rozet/damak tipi/seviye), `lang.ts` (ENGLISH_ENABLED, LANG, LOCALE; testlerde hep tr). Yeni metin = tr.ts + en.ts ikisine birden. Tarih biçimi LOCALE ile; scoring/origins veri anahtarları 'tr-TR' kalır.
- Tema: theme.ts `themed(() => StyleSheet.create(...))`; modül düzeyinde renk okuma yok.
- Büyük yazı: düğme/yazı alanı minHeight, maxFontSizeMultiplier 2 (sekme/hafta şeridi etiketleri 1.2-1.3).
- Bu ortamdan erişilemeyen: supabase.co, docs.expo.dev, api.expo.dev (`npx expo install` çalışmaz, npm ile sabitle), api.appstoreconnect.apple.com (ASC işleri GitHub Actions'ta).
- Ajan: yalnız sahip isterse, en fazla 2, sonnet. Ekran görüntüsü: tek montaj, deviceScaleFactor 1. Web önizleme: `npx expo export -p web` + scratchpad'deki serve.mjs/shots*.cjs (localStorage'a örnek veri).

## 5. HATIRLAT: Android denemeleri (14 Ara haftası; o hafta oturum başında listeyi ver)
1. Kurulum: son APK (https://cupped-updates.beratyapar4.workers.dev/android) kurulu mu, güncelleme geliyor mu.
2. Giriş: Google ile giriş, çıkış, yeniden giriş (fincanlar geri gelir), iPhone↔Android eşitleme, internetsiz kayıt, hesap silme.
3. Klavye: Ayarlar alt alanları, Damak Uyumu kod alanı, menşe arama (11 Ara KeyboardAvoidingView eklendi).
4. Geri tuşu: geri yükleme ekranında uygulamayı kapatmamalı; açılır pencerelerde pencereyi kapatmalı.
5. Tema: canlı tema değişimi.
6. Ana sayfa: kart döngüsü, seviye yazısı, hızlı kayıt, uçak modunda açılış, "Serini kurtar".
7. Özet ekranı: alt boşluk ve "Bu slaytı paylaş"; WhatsApp'a paylaşılan görsel boş gitmemeli.
8. Bildirim simgesi; widget gece yarısı yenilemesi ve telefon yeniden başlatıldıktan sonra.
9. Büyük yazı (telefon ayarı en büyük) ve TalkBack ile bir fincan ekleme.
10. Tablet (varsa): yan menü, yatay ekran.
11. (13 Ara gecesinden sonra) Paylaşılan görsel WhatsApp'ta net mi (1080 piksel olmalı, önceden bulanıktı) ve boş değil mi; Duvar posteri ve Özet slaytı da.
12. Telefon İngilizceyken: günlük hatırlatma bildirimi, menşe listesi, Duvar ay adları İngilizce mi.
13. Uçak modunda 1 saatten uzun bekleyip "Çıkış": çıkmamalı, "eşitlenemedi" demeli.
Ayrıca iPhone'da da: en büyük yazıyla ana sayfa/form/ayarlar; VoiceOver ile fincan ekleme ("Fincan kaydedildi. Tadım puanı X" duyurusu).

## 6. Derleme bekleyenler (sahip "gönder" deyince, tek derlemede)
- 12 Ara DERLENDİ (3. denemede, iPhone Ad Hoc + Android APK başarılı, runtime ios 81cca8b / android 2a07122): aşağıdaki yama + expo-image. Ders: AppIntent `static var title/description` SABİT yazı olmalı (L(...) AppIntents meta verisini bozar); ControlWidget .description LocalizedStringResource ister. Sahip iki telefona yeni sürümü kurmalı. Bekleyen: docs/derleme-bekleyen/sonraki-derleme.patch (widget, 13 Ara gecesi).
- HAZIR YAMA: `git apply docs/derleme-bekleyen/sonraki-derleme.patch` (sonra yama dosyasını sil). İçerik:
  - iOS widget İngilizce: `L(tr, en)` + `widgetIsTurkish`; AddCupIntent'te `LocalizedStringResource(String.LocalizationValue(L(...)))` — derlemede kontrol et.
  - Android widget: values-en/cupped_widget.xml, Kotlin metinleri string kaynaklarından, son widget kaldırılınca gece yarısı alarmı iptali (onDisabled).
  - app.json `locales` (locales/tr.json, locales/en.json: kamera/foto izin metinleri) + CFBundleLocalizations [tr, en]. Kamera metni düzeltildi: "Giriş yaparsan fotoğrafların yalnızca senin erişebildiğin hesabına yedeklenir" (eski "telefonunda kalır" yanlıştı).
  - Xcode/Gradle'da hiç derlenmedi: ilk derleme hatası buradan çıkabilir.
- Öneri (onay gerekmez, sonraki derlemeyle): fotoğraflar için expo-image (disk önbelleği).
- Derleme yolları: iPhone Ad Hoc `adhoc.yml` (~50 dk, Intel Mac) → https://cupped-updates.beratyapar4.workers.dev/install; Android `android.yml` (~15 dk) → …/android. Yeni iPhone kaydı: `register-device.yml`. Android imza: gizli değer ANDROID_SIGNING. OTA imza: UPDATES_SIGNING_KEY (yoksa yayın durur).

## 7. Apple tarafı
- TestFlight: Apple arka uç hatası (beta sözleşmesi kaydı eksik). Dış gruba gönderim API 422, sitede "Submit for Review" düğmesi yok; internal gruba da davet gitmiyor. Vaka 103022674801 üst ekipte (9 Ara). Araç: `testflight-external.yml` + scripts/ascBeta.mjs (Apple düzeltince çalıştır). Yayını engellemiyor.
- DSA: vaka 103024177018, e-Devlet ikametgâh + İngilizce çeviri ile 10 Ara ONAYLANDI.
- Küçük İşletme: 12 Ara onaylandı; RevenueCat'e tarih girildi.
- Ad Hoc kurulumda satın almada Apple hesabı e-posta/şifre sorulması NORMAL (sandbox). Mağaza/TestFlight'ta Face ID penceresi. Sahip sandbox hesabı açmadı.
- ASC araçları (GitHub Actions, gizli değerler ASC_API_KEY_*): `asc-listing.yml` mode dry/apply (scripts/ascListing.mjs: en-US sayfa, ülkeler, abonelik ülkeleri, inceleme notları — store/en-description.txt, store/review-notes.txt), prices-dry/prices-apply (scripts/ascPrices.mjs). İnceleme notu: "5 kez dokun" YOK (mağaza sürümünde gizli deneme bölümü kapalı: IS_STORE_BUILD); ödeme ekranı Ayarlar > Cupped Premium.
- App Store Connect'te girilenler: gizlilik etiketleri (9 tür), fiyat ücretsiz, yaş 4+, içerik hakları, sürüm 1.0 metinleri (TR + EN), abonelik grubu + iki plan "Ready for Review" (taslak gönderimde), App Compliance (DSA tamam).
- İsteğe bağlı ileride: App Accessibility (cevap taslağı APP_STORE.md), App Store Server Notifications (RevenueCat), Nominations (yayından 2-3 hafta önce).

## 8. Güvenlik
- Supabase: RLS tüm tablolarda; 0003 boyut/sayı sınırları; 0004 (12 Ara çalıştırıldı): deneme tarihi gelecek olamaz, fincan sınırı yalnız yeni fincanda, gereksiz yetkiler kaldırıldı.
- Güncelleme sunucusu (Cloudflare Worker, updates-server/): imzalı manifest, '..' reddi. İmza ayrı işte (npm yok).
- KARAR (12 Ara): depo açık KALIR, düzen bozulmaz (son 2 haftada sayfayı yalnız 1 kişi=sahip görmüş). Bilinen risk: depo herkese açık — fiyat planı, e-posta, Ad Hoc IPA (cihaz UDID'leri) ve APK `updates` dalında görünür. Özel yapmak için önce updates dalı + Pages (gizlilik/tanıtım) başka yere (Cloudflare R2 ya da ayrı açık depo) taşınmalı; Claude hazırlayabilir. Diğer öneriler: imza anahtarını GitHub Environment'a koy, main dal koruması, eas-cli sürümünü sabitle.
- Bilerek bırakılan: tüm fincanlarını tek tek silen (≥3 eşitlenmiş) kullanıcıda hesaptakiler geri iner (sync.ts güvenlik koruması); Android'de paylaşım her zaman "tamamlandı" sayılır.

## 9. Mimari özet
- Expo SDK 58, Expo Router (src/app), TypeScript. Veri: AsyncStorage (src/lib/storage.ts + store/*), eşitleme Supabase (sync.ts, syncMerge.ts; WeakMap özet önbelleği), abonelik RevenueCat (purchases.ts), erişim access.ts/useAccess.ts/trialGuard.ts (Anahtar Zinciri).
- iPad: Apple alt menüsü (patchDeps yaması; KVO ile ortalanır). Android tablet ≥700dp: SideBar + tabletOrientation. Telefon: iOS NativeTabs, Android TabBar.
- Widget: iOS targets/widget, Android modules/cupped-widget (gece yarısı alarmı, BOOT_COMPLETED).
- Hata raporu Sentry; analitik yok; toplu istatistik Supabase stats şeması (10 kişiden küçük grup gösterilmez).
- Supabase projesi nmncminwyykxtljeareb (AB). Google OAuth ve Apple anahtar bilgileri docs/GIRIS_PLANI.md / OTURUM_GECMISI.md.

## 10. 11-12 Ara'da yapılanlar (özet)
- Hata avı (4 ajan turu): deneme başlangıcı geçmiş tarihli fincan/yedekle kısalmaz; silme sırasında eşitleme durur (pauseSync); hesap silme hatasında fotoğraflar yeniden yüklenir; düzenlemede eski fotoğraf hesaptan silinir; Android paylaşım dosyası 2 dk sonra silinir; Instagram vazgeçme hata değil; fotoğraf kaydedilemezse uyarı; özet otomatik ilerleme; ipucu turu çift dokunuş; bildirim izni kapalıysa Ayarlar'da uyarı; Android klavye (match, OriginPicker); SideBar çentik boşluğu.
- Büyük yazı, ekran okuyucu (çipler radyo/onay kutusu, ayar satırları tek cümle, kayıt sonrası duyuru), performans (eşitleme 20k fincanda 205→25 ms).
- İngilizce: uygulama + gizlilik/koşullar sayfaları (docs/en/) + mağaza; Türkçede "Skor" kalıntıları "Tadım puanı" oldu.
- Fincan Duvarı damak tipi artık diğer ekranlarla aynı (yalnız yıl hesabı çelişiyordu).
- Güvenlik turu: worker, imza, Supabase 0004, quick-function auth.
- Testler: useAccess, reminders, share, photos, metrics, survey, settingsStore, Misc ekranlar.
- Google Play kapak görseli: store/google-play-kapak.png.

## 11. Gece incelemesi (13 Ara gecesi) — 11 düzeltme commit'i DALDA, main'e GİTMEDİ
Sahip "yayınla" derse: `git push origin HEAD:main` (yalnız JS; OTA ile yeni derlemeli telefonlara gider). Kontroller geçti: vitest 391, jest 95, tsc, lint, web/iOS/Android paketleri.
Düzeltilenler (hepsi testli):
- YÜKSEK: Oturum süresi dolmuş + internetsiz "Çıkış" hesaba gitmemiş fincanları siliyordu (Supabase ağ hatasında session:null döner, kod bunu "çıkılmış" sayıyordu). "Verilerimi sil" aynı durumda hesabı silmeden "tamam" diyordu.
- Okunamayan kayıt = boş varsayımı (profil/ayar/ölçüm/sayaç): anlık depolama hatasında deneme başlangıcı, açılış günleri, hatırlatma saati sessizce sıfırlanabiliyordu, profil yoksa anket yeniden açılıp profili eziyordu → store/readKey.ts readJsonStrict (yeniden dener, okunamazsa yazmaz).
- Eşitleme yarıda kalınca silinen fincan geri iniyordu; eski kurulum kurucu üyeliğini ilk yeni fincanda kaybediyordu; yeniden puanlamada zincir cezası güncellenmiyordu.
- Geri yükleme ekranı bağlantı takılınca sonsuza dek dönebiliyordu → 30 sn sonra yeniden dene/çık. Ekran hatasında kendi TR/EN "Tekrar dene" ekranı (ErrorBoundary, Sentry'ye rapor).
- Yedek içe aktarma yarım kalmıyor, >40 MB / geçersiz format reddi. "Tüm verileri sil" dosya silinemezse başarı demiyor.
- İngilizce telefonda Türkçe kalanlar: günlük hatırlatma bildirimi, menşe seçici, "35 dk önce", "3 fincan", Duvar ayları, Android bildirim kanalı.
- Küçükler: ayar anahtarlarında hata uyarısı, düzenleme kaydı kilitlenmez, abonelikte çift dokunuş, Damak Uyumu yeni QR/yapıştırma boşluğu.
- 4. tur: yedek JSON paylaşımdan sonra önbellekten siliniyor; Profil/İlerleme sekmeleri 20k fincanda çizim başına ~50 ms (bilgisayarda) hesap yapıyordu → useMemo; güncelleme sunucusu Ad Hoc kaydını doğruluyor (worker main'e gidince yeniden yüklenir).
- 5. tur: fincan kaydında dosya ikinci kez okunmuyor (yedek bellekteki metinden); QR tarayıcı açıkken ekran okuyucu arkaya geçmiyor; büyük yazıda fincan satırında mekan 2 satır; platform denetiminde ciddi fark yok. İki bağımsız gerileme gözden geçirmesi yapıldı (biri Damak Uyumu'nda gerileme yakaladı, düzeltildi + test). Görsel kontrol (ekran görüntüsü) yapılmadı: hata ekranı, Damak Uyumu, fincan satırı cihazda bakılmalı.
- 6. tur: widget yerel kodunda ciddi hata yok; derleme yaması hazır (docs/derleme-bekleyen/sonraki-derleme.patch: iOS widget saat dilimi her seferinde güncel, Android gece yarısı alarmı uyku modunda da çalışır — setAndAllowWhileIdle). Supabase'de kritik açık yok; supabase/migrations/0005_temizlik.sql HAZIR, ÇALIŞTIRILMADI (sahip SQL Editor'da çalıştırır): silinmiş fincan sınıra sayılmaz, id uzunluğu, fotoğraf alt klasör yasağı, search_path. Panelde kontrol: anonim giriş kapalı mı, stats şeması "Exposed schemas"ta değil mi, fotoğraf sayısı/depolama sınırı.
- 7. tur: kahve kontrolü küçültülmüş kopyayla (48 MP fotoğraf iki kez çözülüp düşük bellekli Android'de çökebiliyordu); küçültülemeyen HEIC/PNG .jpg diye saklanmıyor (fotoğrafsız kayıt + uyarı); deklanşör çift dokunuş; emojili takma ad (profil harfi/kırpma); oturum okunurken "yedekle" kartı çıkmıyor. Sahip kararı: 1 günlük seri için "Serini kurtar" gösteriliyor (≥2 mi olsun?); seri kurtarma kartı kapatılamıyor ve deneme kartıyla aynı anda çıkabiliyor; ilk açılış anketi takma ad/hedef/günlük fincan sorularını sormuyor (FLOW=[0,2,3,4,7], bilinçli mi?).
- 8. tur: abonelik — açılıştaki eski anonim sorgu girişli aboneyi "değil" yapabiliyordu (kimlik sayacı), çıkışta önceki hesabın Premium'u bellekte kalıyordu, öne gelişte yenileme eklendi; tema — durum çubuğu uygulamanın temasını izliyor, Android alt çubuk Ayarlar'da hemen güncelleniyor. Sahip kararı: PAYWALL_PREVIEW=true mağaza derlemesinde de açık (her şey ücretsizken iPhone'da satın alınabiliyor) — yayında kapatılmalı mı?
- 9. tur (uzun süredir açık "Android paylaşım görseli" maddesi): 21 Kas'tan beri Android'de paylaşılan görsel ~410 piksel (bulanık) çıkıyordu — view-shot Android'de boyutu PİKSEL okur, kod ekran ölçeğine bölüyordu (yalnız iOS'ta denendiği için fark edilmedi). Düzeldi + test. Ayrıca yakalamadan önce iki kare bekleniyor, Duvar/Özet fotoğraflarında geçiş animasyonu kapalı (yarım yüklenen kare boş çıkmasın). "WhatsApp'a boş görsel" cihazda yine denenmeli; boş çıkarsa expo-sharing'in Android içerik adresine bakılmalı.
- 10-11. tur: hata ekranı ayrı bileşen (CrashScreen) + test, Damak Kartı çizim testi; kayıt sürerken Kapat devre dışı; geçmiş tarihli fincan "damak evrimi" kutlamaz.
- 12-13. tur: web önizlemede İngilizce montaj (Ana sayfa, Ayarlar, Damak Uyumu, Tüm fincanlar) hatasız; "Verilerimi sil" oturum bir an görünmese de hesaptakileri silmeyi deniyor. Sahip kararı: oturum kendiliğinden düşerse (çıkış yapılmadan) ve başka hesapla girilirse eski hesabın telefondaki fincanları yeni hesaba yüklenir — sormalı mı, silmeli mi? Telefonda dosyası kaybolan fotoğraf hesapta kırık kalır (düşük).
- 14-15. tur: Ayarlar'da çıkış/silme sürerken ikinci işlem başlamıyor (iç içe "yine de çık" onayı testli); Duvar/Pasaport/damak kodu hesapları önbellekli; fincan formu kayıt 20 sn'de bitmezse kapatılabiliyor (önceki gece düzeltmesi takılan kayıtta ekranı kilitliyordu — gözden geçirmede yakalandı).
- 16. tur (test kör noktaları — "neden tekrarlıyor"un ikinci kökü: sahte bağımlılıklar hep başarılı dönüyordu): Verilerimi sil hesaptaki profil/ayar silinemezse başarı demiyor; bir bildirim kurulamazsa (iOS geçmiş tarih) diğerleri yine kuruluyor (önceden hepsi düşüyordu); yarım inen fotoğraf silinip yeniden deneniyor. Her birine "düzeltme olmadan başarısız" doğrulanmış test eklendi.
- 16. tur (ilk hafta simülasyonu): Damak Kartı 1-4 fincanda "Damak tahmini · n/5" (ana sayfa/profil "tahmin" derken kart "kimlik" diyordu; web önizlemede bakıldı); ilk damak evrimi kutlaması ilk fincandan ≥7 gün sonra. Bilinçli bırakılan: Özet'in "tip" slaytı dönemin tamamına bakar, profildeki son-10 tipinden farklı olabilir.
GÜVENLİK ÖNERİLERİ (iş akışları, denenmeden değiştirilmedi; sahip onayıyla tek seferde): `update` işinde contents: write gereksiz → read + checkout persist-credentials:false; eas-cli@latest yerine sabit sürüm; testflight.yml .p8 dosyası npm ci'dan sonra yazılmalı; izin bloğu olmayan iş akışlarına `permissions: contents: read`; gradle/actions SHA ile sabitlenmeli; easBuildLogs çıktısı herkese açık loglarda. Ad Hoc IPA (cihaz UDID'leri) açık dalda — bilinen risk.
NEDEN TEKRARLIYOR: (1) deneme/abonelik 3-6-11-12 Ara'da ayrı ayrı düzeltildi: başlangıç 4 yerde tutuluyor (metrics, Anahtar Zinciri, sunucu, en eski fincan) → yayından sonra tek kaynağa indirilmeli. (2) "okunamazsa boş say" kalıbı aynı kök nedenli hataları üretiyordu → artık tek yardımcı.
Bırakılan (karar/test): RevenueCat başka cihazda kullanılmış hesaba girişte abonelik "yok" görünebilir (sandbox testinde dene); ikinci cihazda giriş profil/ayarda "son eşitleyen kazanır"; aynı fincan iki cihazda aynı anda düzenlenirse biri kaybolabilir; çıkış sırasında dosya silinemezse oturum kapanmış ama veri kalmış olur (uyarı çıkar); vazgeçilen fotoğrafın küçük kopyası önbellekte kalır; yolculukta saat dilimi değişince bildirimler uygulama açılana kadar eski saatte; AddCupIntent başlığı EN'de de "Kahve ekle".
