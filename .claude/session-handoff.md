# Cupped: durum notu (yeni oturum buradan başlar) — 17 Ara 2026 yeniden yazıldı

Ayrıntılı geçmiş: docs/OTURUM_GECMISI.md (yalnız grep ile). Yayın günü: docs/YAYIN_GUNU.md. Mağaza metinleri/formlar: docs/APP_STORE.md. Abonelik planı: docs/ABONELIK_PLANI.md.

## 0. Yeni oturumda ilk iş
- Sahip ÇOK kısa, sade Türkçe ister ("çok uzun yazmışsın" der). Az soru; "ne gerekiyorsa yap" dediyse yap. Teknik ayrıntı değil sonuç + sıradaki adım.
- Önce `git pull`. Derleme BAŞLATMA (sahip "gönder" demeden). main'e push = telefonlara yayın: sahip açıkça "gönder/yayınla" demeden yapma.
- 14-20 Ara: Android deneme haftası (liste bölüm 5). Sahip sorun görürse ekran görüntüsü atar.

## 1. Genel durum (17 Ara)
- Uygulama iPhone/iPad/Android'de çalışıyor; OTA çalışıyor. Runtime için aşağıdaki 22 Ara maddelerine bak.
- SON YAYINLAR (hepsi preview kanalı, telefonlarda): 13 Ara gece ~40 düzeltme; 13 Ara simge ortalama + seri simgesi kahve çekirdeği; 17 Ara Premium gizleme + fotoğraflar R2 + hesaba 720 px.
- ÜCRETSİZ YAYIN KARARI (17 Ara): abonelik açılmayacak (bkz. bölüm 3). PAYWALL_PREVIEW=false, SUBSCRIPTION_LAUNCH=null → Premium satırı/ödeme sayfası gizli (bağlantıyla açılırsa ana sayfaya döner), deneme sayacı işlemez, herkes ücretsiz.
- Fotoğraflar artık Cloudflare R2'de (bölüm 8). Supabase fotoğraf deposu tamamen bırakıldı (eski fotoğraflar taşınmadı; sahip "önemi yok" dedi; telefonlarda duruyorlar).
- App Store: TR+EN sayfa hazır; EN açıklama + inceleme notu 17 Ara ASC'ye yazıldı (abonelik paragrafı çıkarıldı, "tamamen ücretsiz, uygulama içi satın alma yok"). 174 ülke, Küçük İşletme ve DSA onaylı.
- Google Play: metin + kapak görseli hazır; geliştirici hesabı henüz yok.
- Testler: vitest 582, jest 123 geçiyor. Kontroller: `npx tsc --noEmit`, `CI=1 npx expo lint`, `npx vitest run`, `npx jest` (commit'i bunlar geçerse yap: `... && git commit`).

- 22 Ara: OTA b1675ab (eski runtime ios 81cca8b / android 2a07122): eşitleme fotoğraf düzeltmeleri + ajan denetiminden 12 düzeltme (gün değişimi `useNow`, bildirim izni `notificationPermission` ok/ask/blocked, EN biçimler, koyu tema, 320 px). Bugüne bağlı ekranlarda `new Date()` yerine `useNow()` kullan (React Compiler saklıyor; 23 Ara'dan beri jest de derleyiciyle çalışıyor ve Home testi bunu yakalıyor).
- 22 Ara: bekleyen widget yaması uygulandı, deneme derlemeleri başlatıldı (Ad Hoc + Android APK). YENİ RUNTIME ios 5cb26a3 / android 403a247: bundan sonraki OTA'lar yalnız yeni derlemeyi kuran telefonlara gider.
- 23 Ara (OTA 882bceb, runtime 5cb26a3 / 403a247; gizlilik sayfası da yayında): RevenueCat abonelik kapalıyken başlamıyor; gizlilik metinleri fotoğraflar için Cloudflare (AB) diyor (sayfa main'e girince yayınlanır); İlerleme'de uzun seviye adı taşmıyor; YAYIN_GUNU.md ücretsiz yayına göre yeniden yazıldı. Mağaza görüntüleri `store/ekran-goruntuleri/` (iPhone 6,9", iPad 13", Android telefon/tablet; TR+EN; web çiziminden, örnek veriyle, fotoğraflar Mixkit). LinkedIn metinleri docs/LINKEDIN.md. Kurul raporu ve BiGG taslağı depo açık olduğu için depoya konmadı, sahibe dosya olarak gönderildi.
- 24 Ara (yalnız çalışma dalında, telefonlara/siteye GİTMEDİ; sahibin "gönder"i bekleniyor; hepsi OTA ile gider): yedekten geri yükleyip giriş yapınca hesaptaki fotoğrafların silinmesi düzeltildi (syncMerge), eşitleme sürerken yapılan düzenleme/silme ezilmiyor (applyRemoteEntries `seen`), Ocak'ta İlerleme > Fincan Duvarı boş 2027 yerine 2026'yı açıyor (`wallYear`). Eşitleme gerçek kodla iki telefon + rastgele internet kopmasıyla denendi (sync.fuzz.test.ts, 9.000 senaryo): iki telefon aynı fincanı değiştirince ya da eşitleme yarıda kalınca fotoğrafın kaybolduğu 5 durum daha bulundu ve düzeltildi. Aynı yöntemle storage.fuzz, dates.fuzz, crash.fuzz (yazarken kapanan uygulama), 5.000 rastgele dokunuş ve veritabanı erişim kuralları (pglite, iki kullanıcı): başka hata yok. Yılbaşı geçişi (31 Ara - 2 Oca) web'de denendi, sorunsuz.
- 24 Ara: docs/hesap-silme.html + en/delete-account.html (Google Play'in istediği sayfa; main'e girince yayında). docs/ANDROID_DENEME.md: 12 kişi × 14 gün adımları ve davet mesajları. supabase/migrations/0006_haftalik.sql (HENÜZ ÇALIŞTIRILMADI; pglite'ta denendi): `select * from stats.haftalik / stats.genel`.
- 24 Ara (30 ajanlık denetim; çalışma dalı, telefonlara/siteye GİTMEDİ, "gönder" bekliyor; hepsi OTA). KARAR: sahip iyileştirme önerilerini de kabul etti ("yalnız düzeltme" kuralı kalktı). Yapılanlar: puan hikayesi (cupStory), foto anı kartı, yıl özeti afişi + ay/foto slaytları (24 Ara - 14 Oca; YILBAŞINDAN ÖNCE gönderilmeli), fincan araması, yedekleme satırı (BackupRow), hatırlatma sorusu 1. fincandan sonra, sonuçta "Paylaş" düğmesi, rozet ilerlemesi şu ana göre, iPad giriş penceresi, anketten önce açılan arkadaş bağlantısı, eşitlemede iki telefon fotoğraf kaybı (syncScenarios.test), geri alma yalnız son yayını alır, koşullar/gizlilik ücretsiz sürüme göre, docs/en/index.html, sunucuda hesap başına 1 GB fotoğraf sınırı. 0005.sql'den fincan sınırı maddesi çıkarıldı (dosyanın yeni hâli çalıştırılmalı).
- Aynı gün eklendi: takvim görünümü (CupCalendar), kamera ışığı, tam ekran fotoğraf, 5. fincanda damak tipi kutlaması. Dört ajan bunları yeniden denetledi, bulguları düzeltildi.
- Galeriden seçilen fotoğraf son 6 günden birindeyse fincanın günü ondan seçilir (`whenFromPhoto`, "Bugün içtim" ile geri alınır).
- 25 Ara gece (çalışma dalı; telefonlara GİTMEDİ, sahibin "gönder"i bekleniyor; hepsi OTA): fincan sayfasında ve profil tat kartında yıldız verme (RateCup, `rateEntry`), yıldıza tek satır cevap (`tasteReply`), tat motorunda eski fincanlar yavaşça hafifler (TASTE_RULES.drift), eşitleme: çıkış anında hesabın silinmesi + yarım dosya + yanıtı kaybolan ekleme düzeltildi (store/deletedLog.ts, known '?özet'), gizlilik metnine fotoğraf tarihi eklendi. BiGG taslağı sahibe dosya olarak verildi (repoya konmaz).
- Sıradaki öneriler (OTA): (tablet yan yana düzen 25 Ara yapıldı, iPad/tablette denenmeli) tek dokunuşla her zamanki. Sahip kararı: girişten önce ilk fincan, davet bağlantısı için alan adı (QR yalnız Cupped yüklü telefonda işe yarıyor), TR alt başlık, Ayarlar'daki damak hedefi satırı.
- KURUL (23 Ara) önerileri, sahip kararı bekliyor: Play hesabı hemen (12 kişi × 14 gün kapalı test şart → Android ~şubat başı); iOS 4 Oca gönderim / 11 Oca yayın / 18 Oca tanıtım; önce yalnız TR; TR alt başlık `Kahve günlüğü ve damak tipin`; bildirim izni 1. fincandan sonra; abonelik eşiği 25-30 bin değil ~35 bin TL (2027 primiyle yeniden hesap). RevenueCat'li sürüm telefonlardan kalkınca gizlilik sayfasındaki Abonelik bölümü çıkarılabilir.
- BiGG artık 1812: 1,35 milyon TL karşılığı %3 pay (hibe değil); kabulden önce şirket/şahıs işletmesi olmamalı. 2027 tarihleri doğrulanmadı.
- Tanıtım filmi: yayın öncesi "Çok yakında." sürümü Video deposunda, aynı adlı dalda (cupped-tanitim-filmi-YAKINDA.mp4); yayın günü FINAL kullanılır.

## 2. Yayına kadar kalanlar
Sahip:
1. ASC'de taslak gönderimden Cupped Premium abonelik grubunu çıkar; TR açıklamayı docs/APP_STORE.md'deki yeni hâliyle değiştir (abonelik paragrafsız).
2. Android denemeleri (bölüm 5), Google Play geliştirici hesabı, ekran görüntüleri hazır (onay + yükleme). Play'de abonelik ürünü/RevenueCat goog_ anahtarı ŞİMDİLİK GEREKMEZ.
3. Supabase panelinde: Authentication > Providers'ta Email girişini KAPAT (uygulama kullanmıyor; kötüye kullanım), Anonymous sign-ins kapalı olsun; Storage'da artık kullanılmayan `photos` kovasını silebilir; supabase/migrations/0005_temizlik.sql'i ve 0006_haftalik.sql'i (hazır, çalıştırılmadı) SQL Editor'da çalıştırabilir.
4. Sahip ileride mali müşavirle konuşacak (bölüm 3).
Claude (yayından hemen önce): mağaza derlemeleri (iOS expo-update.yml ios_build=true production; Android android.yml store=true .aab). docs/YAYIN_GUNU.md (temel production güncellemesi + geri alma provası dahil). ASC'de sürüm 1.0'a yeni derleme seç (eski build 18'i kaldır), "Manually release".

## 3. Sahip kararları (değiştirme)
- ÜCRETSİZ YAYIN (17 Ara): Para kazanmak = vergi mükellefiyeti + aylık Bağ-Kur (~9-10 bin TL). GVK 20/B istisnasında (özel banka hesabı, %15 stopaj, 2026 sınırı ~5,3 milyon TL) mükellefiyet yok ama Bağ-Kur belirsiz → mali müşavir. Küçük gelirde zarar. Plan: ücretsiz yayınla, kullanıcı sayısı Bağ-Kur'u rahat karşılayacak gibi olunca (kabaca aylık satış 25-30 bin TL üstü) aboneliği aç. Açma = SUBSCRIPTION_LAUNCH tarihi + PAYWALL, yalnız MAĞAZA İNCELEMESİNDEN GEÇEN YENİ SÜRÜMLE (OTA ile açmak iki mağazanın da gizli özellik kuralına aykırı; 25 Ara); kurucu kuralı o gün işler (o tarihe kadar ≥5 fincan → 1 yıl ücretsiz; kural istenirse değiştirilir). Mağaza metnine abonelik paragrafı geri eklenir (git geçmişinde). Uygulamada "şu an ücretsiz" notu İSTENMEDİ.
- TÜBİTAK BiGG (1512) fikri: sahip 1. sınıf üniversite öğrencisi (şart sağlanıyor). Plan: önce yayın + kullanıcı kitlesi (pazar puanına yarar), sonra üniversite TTO/teknokente başvuru; 2027 çağrısı muhtemelen bahar. Ar-Ge yönü: cihazda kahve tanıma modeli, damak tipi algoritması, Damak Uyumu. Destek Bağ-Kur'a harcanabilir mi → TTO'ya sorulacak. Sahip isterse proje özeti / e-posta taslağı hazırlanır.
- Abonelik (açılınca): 14 gün deneme ilk fincandan, sonra yalnız YENİ fincan Premium; geçmiş/duvar/yedek ücretsiz. Fiyat TR 79,99/499,99 TL; ABD 3,99/24,99 $.
- Giriş isteğe bağlı (Apple/Google). Kullanıcı denemesi yapılmayacak. İyileştirme önerileri kabul (24 Ara); büyük işler önce sorulur.
- Dil: telefonun diline göre (tr değilse EN). Uygulama içi dil seçici İSTENMEDİ (iPhone: Ayarlar > Cupped > Dil çalışır).
- App Store adı TR "Cupped", EN "Cupped: Coffee Diary". Kategori Yemek ve İçecek + Yaşam Tarzı, 4+. Çin kapalı.
- Logo/ikon eski hâliyle. Rozetler şimdilik kalsın. Depo açık kalır.
- Seri simgesi her yerde kahve çekirdeği (Bean). Bildirim başlığındaki 🔥 kaldı (emoji alternatifi yok).

## 4. Çalışma kuralları (teknik)
- Dal `claude/expo-setup-guide-9xz45k` (PR açma). Yayın: `git push origin HEAD:main` → expo-update.yml (test+lint+OTA preview). Son commit `[skip ci]` ise iş akışları BAŞLAMAZ → elle: `gh api -X POST repos/perso1224/Cupped/actions/workflows/expo-update.yml/dispatches -f ref=main -f 'inputs[channel]=preview' -F 'inputs[ios_build]=false'`. updates-server/ değişince updates-server.yml sunucuyu yükler (elle de dispatch edilebilir).
- PARMAK İZİ: targets/, modules/, app.json, package.json, scripts/patchDeps.mjs değişirse runtime değişir → kurulu telefonlara OTA gitmez. Bunlar docs/derleme-bekleyen/*.patch'te bekler. Kontrol: `npx expo-updates runtimeversion:resolve --platform ios` = 5cb26a3…, android = 403a247….
- Erişilemeyen hostlar: supabase.co, docs.expo.dev, api.expo.dev, ASC API, cupped-updates…workers.dev (sunucuyu doğrulamak için deploy günlüğüne bak: "env.PHOTOS (cupped-photos (eu))").
- i18n: yeni metin tr.ts + en.ts ikisine. timeLabel TR 24 saat / EN 12 saat. Tema: themed(); modül düzeyinde renk okuma yok.
- Depolama: okuyup-yazan yerlerde store/readKey.ts readJsonStrict (okunamazsa yazma). Testlerde gerçek hata şekillerini taklit et (getSession {session:null,error}, izin {status,canAskAgain}).
- Ajan: yalnız sahip isterse, en fazla 2, sonnet, bütçeli. Ekran görüntüsü: tek montaj, deviceScaleFactor 1; web önizleme: `npx expo export -p web` + scratchpad tools/shots.cjs (LOC, ROUTES, N, SCROLL ortam değişkenleri; localStorage'a örnek veri).

## 5. Android denemeleri (14-20 Ara; sahip yapıyor)
1. Kurulum/güncelleme geliyor mu (Ayarlar > Sürüm saati). 2. Google giriş/çıkış/yeniden giriş, iPhone↔Android eşitleme, internetsiz kayıt, hesap silme. 3. Klavye (takma ad, Damak Uyumu kodu, menşe arama). 4. Geri tuşu (pencereler kapanır, geri yükleme ekranında uygulama kapanmaz). 5. Canlı tema. 6. Ana sayfa (kartlar, hızlı kayıt, uçak modunda açılış, Serini kurtar). 7-11. WhatsApp'a paylaşılan görsel net ve dolu (fincan kartı, Duvar posteri, Özet). 8. Bildirim simgesi, widget gece yarısı/yeniden başlatma. 9. En büyük yazı + TalkBack ile fincan ekleme. 10. Tablet. 12. Telefon İngilizceyken bildirim/menşe/Duvar ayları. 13. Uçak modunda 1 saat+ bekleyip Çıkış: çıkmamalı. 14. Simgeler kutularında ortalı mı. 15. YENİ: girişli telefonda fotoğraflı fincan → diğer telefonda fotoğraf iniyor mu (R2).

## 6. Derleme bekleyen (sahip "şimdilik gerek yok" dedi → mağaza derlemesine eklenecek)
- 24 Ara denetiminden, hepsi parmak izini değiştirir: READ_PHONE_STATE iznini engelle; kamera `required=false`; CFBundleDevelopmentRegion en; widget Info.plist çevirileri; widget foto en çok 900 px; Kontrol Merkezi düğmesi cihazda denenmeli; Android yedek kurallarında `.expo-internal` + updates.db hariç; Android widget varsayılan metinleri İngilizce (+values-tr), düzendeki sabit Türkçe; seri 100+ yazı boyu; kamera izin metnine QR; expo-store-review. Fikirler: Android foto widget'ı, widget ekle düğmesi, hızlı ayar kutucuğu.
- 25 Ara: bekleyen yerel değişikliklerin hepsi HAZIR: `.claude/derleme-bekleyen.patch` (`git apply` ile; denendi, prebuild + testler temiz, Swift/Kotlin derlenmedi). Sahip derlemeyi onaylayınca uygula, ÖNCE bekleyen OTA'yı yayınla (sonrası yalnız yeni derlemeyi kuranlara gider). Telefonda bak: iPhone "Son fincanım" widget'ı, Kontrol Merkezi düğmesi, Kestirmeler İngilizce; Android widget'lar TR/EN, kamera + QR, Google girişi, paylaşma, yeni telefona geri yükleme. R8 zaten açık.
- 25 Ara: derlemeye iki yama daha (SIRAYLA: derleme-bekleyen → derleme-2-puan → derleme-3-surum; sonra npm ci): mağaza puanı isteme (expo-store-review; mağaza bağlantıları `STORE_LINKS` boşken satır gizli) ve üç küçük sürüm (react-native 0.88.2, expo-notifications, expo-updates). Expo 58.1 / router 58.1 / screens 4.31 bilerek alınmadı (yayından sonra). Parmak izi preview ios a434226 / android 662eff6, production 9c28b21 / 7f3bde8. Yerel derleme denenmedi. Derleme öncesi OTA şart.
- 25 Ara: son denetim "yayınlanabilir" dedi. main'e push yalnız OTA yayınlar + güncelleme sunucusunu yeniden kurar, derleme başlatmaz; push'tan sonra akışın gerçekten başladığına bak (`queue: max` yeni).
- 25 Ara (ikinci tur, OTA, GÖNDERİLMEDİ): akşam üçüncü bildirim, yedek dosyası, metinler, tablet iki sütun, gezinti hataları, `+not-found`, testler sıkılaştırıldı. Eşitleme: sürümün okuduğu değerler (yöntem, not…) değişince hesap bir kez baştan çekilir. Doğuya uçunca hatırlatmalar yerel saate kaymaz (açık).
- 25 Ara: derlemeler artık yalnız elle başlar (push tetikleyicileri kaldırıldı); "Güncellemeyi geri al" ikinci basışta durur, ileri almak için `again`.
- Ders (12 Ara derlemesi): AppIntent `static var title/description` SABİT yazı olmalı; ControlWidget .description LocalizedStringResource ister.
- İsteğe bağlı: Android per-app dil menüsü için localeConfig (sahip istemedi).
- Derleme yolları: iPhone Ad Hoc `adhoc.yml` (~50-70 dk; GitHub Mac bazen verilmez → yeniden çalıştır) → …workers.dev/install; Android `android.yml` (~15 dk) → …/android.

## 7. Apple
- TestFlight: Apple arka uç hatası (beta sözleşmesi kaydı eksik), vaka 103022674801 üst ekipte; yayını engellemez. Araç: testflight-external.yml + scripts/ascBeta.mjs (Apple düzeltince). 25 Ara: Apple "48 saat içinde düzelir, SONRA yeni derleme yükleyin" dedi (süre 26 Ara 22:26 TR saatinde doluyor); bekleyen derleme yaması bu yüklemeyle birlikte gitsin, sahip onayıyla.
- ASC araçları: `asc-listing.yml` mode dry/apply (store/en-description.txt, store/review-notes.txt), prices-dry/apply.

## 8. Mimari / altyapı
- Expo SDK 58, Expo Router, TS. Veri AsyncStorage (storage.ts + store/*); eşitleme Supabase (sync.ts, syncMerge.ts; projesi nmncminwyykxtljeareb, AB); abonelik RevenueCat (purchases.ts, kapalı); erişim access.ts/useAccess.ts/trialGuard.ts.
- FOTOĞRAFLAR (17 Ara): Cloudflare R2 kovası `cupped-photos` (EU), güncelleme sunucusunda updates-server/photos.js: PUT/GET /photos/<ad>.jpg, POST /photos/delete, /photos/delete-all; Supabase oturum anahtarı /auth/v1/user ile doğrulanır, kullanıcı başına `<uid>/` klasörü, yalnız JPEG ≤5 MB. Uygulama: src/lib/remotePhotos.ts; hesaba 720 px kopya (telefonda 1080 kalır). wrangler.toml r2_buckets PHOTOS jurisdiction eu + [vars] SUPABASE_URL/ANON_KEY. GitHub "Cupped GitHub" Cloudflare anahtarında R2 Edit var.
- Ücretsiz kotalar: Supabase 500 MB DB / 50k MAU; R2 10 GB + 1M yazma + 10M okuma/ay; Workers 100k istek/gün; Sentry Developer (ücretsiz) 5k hata/ay — 17 Ara Business denemesi bitti, kendiliğinden ücretsiz planda.
- Widget iOS targets/widget, Android modules/cupped-widget. Hata raporu Sentry + kendi CrashScreen (ErrorBoundary). Analitik yok.

## 9. Bilinen / bilerek bırakılan
- Deneme başlangıcı 4 yerde tutuluyor (metrics, Anahtar Zinciri, sunucu, en eski fincan) → abonelik açılmadan önce tek kaynağa indirilmeli.
- Oturum kendiliğinden düşüp başka hesapla girilirse eski hesabın telefondaki fincanları yeni hesaba yüklenir. İkinci cihazda profil/ayar "son eşitleyen kazanır". Aynı fincan iki cihazda aynı anda düzenlenirse biri kaybolabilir.
- 1 günlük seri için "Serini kurtar" çıkıyor; anket takma ad/hedef sormuyor (FLOW=[0,2,3,4,7]).
- İş akışı güvenlik önerileri (contents:read, eas-cli sürüm sabitleme, .p8 npm ci'dan sonra) uygulanmadı.
- 24 Ara: 7a4331d telefonlara yayınlandı (iOS + Android, OTA). Dikkat: `android.yml`/`adhoc.yml` değişip main'e gidince derleme kendiliğinden başlıyor; bu sefer ikisi iptal edildi.
- 24 Ara (dalda, yayınlanmadı): **tat motoru** `src/lib/taste.ts` + Profil'de `TasteCard`; damak tipi en çok içileni, bu kart yıldızlara göre sevileni söyler. Eşikler `TASTE_RULES`. Damak tipi hesabı değişmedi. Sahip kararı: sesten doluluk ölçümü fikri bırakıldı (gereksiz).
