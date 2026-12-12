# App Store ve TestFlight metinleri

App Store Connect'e kopyala-yapıştır yapılacak metinler. Karakter sınırları parantez içinde; metinler sınırların altında.
`[…]` ile işaretli yerleri kurucu doldurur.

---

## 1. Şimdi gerekenler: TestFlight

### Uygulama kaydı (App Store Connect → Uygulamalar → +)

| Alan | Değer |
|---|---|
| Platform | iOS |
| Ad (30) | `Cupped` (sahip kararı 8 Ara; Play'de `Cupped: Kahve Günlüğü`) |
| Birincil dil | Türkçe |
| Paket kimliği (Bundle ID) | `com.perso1224.cupped` (app.json'daki ile aynı olmalı) |
| SKU | `cupped-ios-1` (sadece senin için bir kod; kullanıcı görmez) |
| Kullanıcı erişimi | Tam erişim |

> Not: "Cupped" adı tek başına App Store'da başka bir uygulamada kullanılıyorsa kabul edilmez. App Store kaydı "Cupped" adıyla kabul edildi (8 Ara). Telefonun ana ekranında da **Cupped** yazar.

### Test bilgileri (TestFlight → Test Bilgileri)

**Beta uygulama açıklaması (4000)**

```
Cupped, içtiğin her fincanı birkaç saniyede kaydettiğin bir kahve günlüğü. Fotoğrafını çek, yöntemi ve yeri seç; Cupped fincanına bir tadım puanı verir ve zamanla damak tipini çıkarır.

Bu beta sürümünde:
• Hızlı fincan kaydı (fotoğraflı ya da fotoğrafsız)
• Tadım puanı ve damak tipi
• Damak Pasaportu: yöntem ve vize damgaları, mekanlar, rozetler
• Günlük seri, haftalık ve aylık Damak Özeti
• Damak Kartı ve paylaşım kartları
• Damak Uyumu: arkadaşınla damak kodunu karşılaştır

Hesap açmak isteğe bağlı: istersen Apple ya da Google ile giriş yapıp fincanlarını hesabında saklarsın, yeni telefonda geri gelir.
```

**Neyi test etmeli? (4000)**

```
Teşekkürler! Lütfen bir hafta boyunca içtiğin her kahveyi Cupped'a ekle.

Özellikle şunlara bak:
1. Fincan eklemek ne kadar sürüyor? Bir yerde takıldın mı?
2. Tadım puanı ve damak tipi sana mantıklı geldi mi?
3. Paylaşım kartını Instagram'da paylaştın mı? Neden paylaştın / paylaşmadın?
4. Hatırlatma bildirimi geldi mi, rahatsız etti mi?

Hata ya da garip bir şey görürsen ekran görüntüsü alıp TestFlight'taki "Geri Bildirim Gönder" ile gönder.
```

| Alan | Değer |
|---|---|
| Geri bildirim e-postası | `beratyapar4@gmail.com` |
| Pazarlama URL'si | Boş bırakılabilir |
| Gizlilik politikası URL'si | `https://perso1224.github.io/Cupped/gizlilik.html` (bkz. bölüm 3) |

**Beta İnceleme bilgileri** (yalnızca dış test için; ilk 100 kişiye kadar iç test bunu istemez)

| Alan | Değer |
|---|---|
| İletişim adı, telefonu, e-postası | `[kurucunun bilgileri]` |
| Giriş gerekli mi? | Hayır (giriş isteğe bağlı; Apple ve Google ile giriş var) |
| İnceleme notu | aşağıda |

```
Cupped hesap gerektirmez; açılışta üç kısa soru sorulur, ardından "Şimdilik hesapsız devam et" ile uygulama tamamen kullanılabilir. İsteyen Apple ya da Google ile giriş yapar; fincanlar ve fotoğraflar hesapta (Supabase, AB) saklanır ve başka cihazda geri gelir. Hesap Ayarlar > Hesap > "Hesabı sil" ile uygulama içinden silinir. Kamera yalnızca fincan fotoğrafı için kullanılır; kamera izni verilmezse "Fotoğrafsız devam et" ile kayıt yapılabilir.

English: Login is optional. After three short onboarding questions, tap "Şimdilik hesapsız devam et" (continue without an account) to use the full app. Users can optionally sign in with Apple or Google to back up and sync their cups and photos (stored in Supabase, EU region). Account deletion is available in-app: Ayarlar (Settings) > Hesap (Account) > Hesabı sil (Delete account). The camera is used only to photograph your coffee; if camera access is denied, tap "Fotoğrafsız devam et" (continue without photo). The UI is in Turkish.
```

---

## 2. Sonra gerekenler: App Store'da yayın

### Metinler

**Ad (30):** `Cupped` (sahip kararı 8 Ara)

**Alt başlık (30):** `Her fincan bir damak kimliği`

**Tanıtım metni (170)** (yayından sonra da sürüm göndermeden değiştirilebilir)

```
Bugün ne içtin? Fincanını saniyeler içinde kaydet, tadım puanını gör, damak tipini keşfet ve pasaportunu damgalarla doldur.
```

**Açıklama (4000)**

```
Cupped, kahve içenler için bir damak günlüğü. Her fincanı birkaç saniyede kaydet; Cupped zamanla neyi sevdiğini sana gösterir.

FİNCANINI KAYDET
Fotoğrafını çek (ya da fotoğrafsız devam et), yöntemi ve yeri seç. Hepsi bu. İstersen tat notları, çekirdeğin menşei, gram, su ve öğütme gibi ayrıntıları da ekle.

TADIM PUANI
Her fincan bir tadım puanı alır: emek, keşif ve derinlik. Yeni bir kafe denemek, farklı bir yöntem seçmek ve tadı not etmek puanını yükseltir.

DAMAK TİPİN
Meyve Kaşifi mi, Klasik Usta mı, Gece Vardiyası mı? İçtiklerine göre damak tipin ortaya çıkar ve zevkin değiştikçe o da değişir.

DAMAK PASAPORTU
Denediğin her yöntem pasaportuna bir damga, keşfettiğin her damak tipi bir vize olarak işlenir. Gittiğin mekanlar ve kazandığın rozetler de burada.

SERİ VE ÖZETLER
Günlük serini koru, haftalık ve aylık Damak Özeti'ni izle. Yıl sonunda tüm fincanların Fincan Duvarı'nda bir arada.

PAYLAŞ
Fincan kartını, Damak Kartı'nı ya da özetini paylaşım menüsünden Instagram, WhatsApp ve diğer uygulamalarda paylaş. Damak kodunla arkadaşlarınla Damak Uyumu'na bak.

14 GÜN ÜCRETSİZ, SONRA CUPPED PREMIUM
İlk fincanından itibaren 14 gün her şey ücretsiz, kart istenmez. Sonrasında yeni fincan eklemek için Cupped Premium (aylık ya da yıllık) gerekir. Abone olmasan da geçmiş fincanların, Fincan Duvarın ve yedeğin hep senin. Abonelik, dönem bitiminden en az 24 saat önce iptal edilmezse otomatik yenilenir; Apple Hesabı ayarlarından yönetip iptal edebilirsin.
Kullanım Koşulları: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Gizlilik Politikası: https://perso1224.github.io/Cupped/gizlilik.html

GİZLİLİK ÖNCE
Hesap açmak isteğe bağlı. Hesapsız kullanırsan her şey telefonunda kalır; giriş yaparsan fincanların ve fotoğrafların yalnız sana açık hesabında saklanır. Reklam yok, verin satılmaz. İstediğin zaman verilerini dışa aktarabilir, silebilir ya da hesabını kapatabilirsin.
```

**Anahtar kelimeler (100)** (virgülle, boşluksuz; adda geçen kelimeler tekrar edilmez)

```
espresso,filtre,türk,kafe,barista,tadım,latte,v60,demleme,çekirdek,rozet,seri,damak,pasaport
```

**Destek URL'si:** `https://perso1224.github.io/Cupped/#destek`

**Pazarlama URL'si (isteğe bağlı):** `https://perso1224.github.io/Cupped/` (tanıtım sayfası, docs/index.html)

**Abonelik (App Store Connect > Abonelikler)** (8 Ara): her iki plana görünen ad + açıklama (TR), inceleme ekran görüntüsü (ödeme ekranı). Uygulama içi ürünler ilk sürümle birlikte incelemeye gönderilir.

### App Review notu (sürüm 1.0 sayfası > Notes; 11 Ara güncel)

DİKKAT: "Sürüm satırına 5 kez dokun" gizli deneme bölümü MAĞAZA derlemesinde kapalıdır (IS_STORE_BUILD). Notta o yol yazılmamalı. Ödeme ekranı mağaza sürümünde Ayarlar > Cupped Premium satırından açılır.

```
No account is required; the whole app works without signing in. Sign in with Apple/Google is optional and only used for backup and sync. To add a coffee, tap the "+" button (photo is optional). A 14-day free trial starts with the first saved cup (no payment details needed). After the trial, a Cupped Premium subscription is required only to add new cups; past cups stay available. The subscription screen can be opened any time from Settings > Cupped Premium. Account deletion: Settings > Account > Delete account.
```

### Kategori ve yaş

| Alan | Değer |
|---|---|
| Birincil kategori | Yemek ve İçecek |
| İkincil kategori | Yaşam Tarzı |
| Yaş sınırı | 4+ (anketteki tüm sorulara "Hayır / Yok") |
| Telif hakkı | `2026 Cupped` (sahip kararı 8 Ara) |

### Uygulama gizliliği (App Privacy anketi)

Güncel durum (5 Ara 2026): giriş isteğe bağlı (Apple/Google + Supabase), hata raporu (Sentry), abonelik (RevenueCat), kendi güncelleme sunucumuz (Cloudflare). Reklam ve izleme yok. Kod değişirse bu tablo da güncellenmeli.

- **"Bu uygulamadan veri topluyor musunuz?" → Evet.** İzleme (tracking) için kullanılan veri: **yok**.

| Apple veri türü | Neden / nereye | Kimliğe bağlı mı | Amaç |
|---|---|---|---|
| İletişim Bilgileri → E-posta Adresi | Apple/Google girişi (Supabase hesabı; Apple'da gizli aktarma adresi olabilir) | Evet | Uygulama İşlevselliği |
| Kullanıcı İçeriği → Fotoğraflar veya Videolar | Fincan fotoğrafları (yalnız giriş yapanlarda hesaba yüklenir) | Evet | Uygulama İşlevselliği |
| Kullanıcı İçeriği → Diğer Kullanıcı İçeriği | Fincan kayıtları: yöntem, mekan adı, tat notları, notlar | Evet | Uygulama İşlevselliği |
| Tanımlayıcılar → Kullanıcı Kimliği | Hesap kimliği (Supabase), abonelik eşleşmesi (RevenueCat) | Evet | Uygulama İşlevselliği |
| Tanımlayıcılar → Cihaz Kimliği | Güncelleme sunucusuna giden rastgele kurulum kimliği; RevenueCat'in anonim kimliği | Hayır | Uygulama İşlevselliği |
| Satın Alımlar → Satın Alma Geçmişi | Abonelik durumu (RevenueCat) | Evet | Uygulama İşlevselliği |
| Kullanım Verileri → Ürün Etkileşimi | Kullanım sayıları (eşitlenen ölçümler; yalnız toplu istatistik) | Evet | Analiz, Uygulama İşlevselliği |
| Tanılama → Çökme Verileri, Performans Verileri | Sentry (kişisel veri gönderimi kapalı, ekran görüntüsü yok) | Hayır | Uygulama İşlevselliği |

**Google Play "Veri güvenliği" formu:**
- Toplanan: Kişisel bilgiler (e-posta adresi, kullanıcı kimliği), Fotoğraflar, Uygulama etkinliği (uygulama içi işlemler, kullanıcı içeriği), Uygulama bilgileri ve performansı (kilitlenme günlükleri), Cihaz veya diğer kimlikler, Finansal bilgiler (satın alma geçmişi; Android'de abonelik açılınca).
- Amaç: Uygulama işlevselliği (+ analiz: kullanım sayıları). Reklam yok.
- Paylaşılıyor mu? Hayır (Supabase, Sentry, RevenueCat ve Cloudflare hizmet sağlayıcısıdır; Google'ın tanımına göre "paylaşım" sayılmaz).
- Aktarımda şifreli mi? Evet. Kullanıcı silme isteyebilir mi? Evet: uygulama içinde "Verilerimi sil" ve "Hesabı sil".
- Hesapsız kullananlarda yalnız cihaz kimliği ve çökme verisi gider; formda "isteğe bağlı" işaretlenebilir.

### Google Play mağaza kaydı (Play Console hesabı 14 Ara haftası)

**Uygulama adı (30):** `Cupped: Kahve Günlüğü`

**Kısa açıklama (80):** `Fincanını kaydet, tadım puanını gör, damak tipini ve kahve pasaportunu keşfet.`

**Tam açıklama (4000):** App Store açıklamasının aynısı; abonelik paragrafında "Apple Hesabı ayarlarından" yerine "Google Play > Ödemeler ve abonelikler bölümünden" ve Kullanım Koşulları adresi `https://perso1224.github.io/Cupped/kosullar.html`.

| Alan | Değer |
|---|---|
| Kategori | Yemek ve İçecek |
| Etiketler | Kahve, Günlük, Yemek ve içecek |
| İçerik derecelendirmesi (IARC anketi) | Hepsi "Hayır" → 3+ / Herkes |
| Hedef kitle | 18+ (çocuklara yönelik değil; "Aileler" programı yok) |
| Reklam içeriyor mu | Hayır |
| Uygulama erişimi (inceleme) | Tüm özellikler hesapsız açık; giriş isteğe bağlı |
| Gizlilik politikası | `https://perso1224.github.io/Cupped/gizlilik.html` |
| Hesap silme bağlantısı | Uygulama içi: Ayarlar > Hesap > Hesabı sil; web: gizlilik sayfasındaki e-posta |
| Grafik öğe (1024×500) | `store/google-play-kapak.png` (8 Ara) |
| Paket | `android.yml` elle, `store` = açık → Artifacts > cupped-play-store (.aab). İlk yükleme "Dahili test" kanalına. |

### Erişilebilirlik (App Store Connect > App Accessibility; isteğe bağlı, 11 Ara taslak)

Yalnız gerçekten desteklenenler işaretlenmeli (Apple yanlış beyanı reddedebilir). Cihazda doğrulanmadan "Evet" deme.

| Özellik | Öneri | Dayanak |
|---|---|---|
| Dark Interface (Koyu arayüz) | Evet | Tema: açık/koyu/sistem, tüm ekranlar themed |
| Reduced Motion (Azaltılmış hareket) | Evet | motion.tsx, BrandIntro, ScoreRing, Tour vb. sistem ayarını okuyor |
| Sufficient Contrast (Yeterli kontrast) | Evet | 5 Ara kontrast düzeltmeleri |
| VoiceOver | iPhone'da baştan sona (fincan ekleme, ana sayfa, ayarlar) denendikten sonra | 6 Ara ekran okuyucu düzeltmeleri; tam tur denenmedi |
| Larger Text (Büyük yazı) | Cihazda en büyük yazıyla denendikten sonra Evet | 11 Ara: düğme ve yazı alanları 2 kata kadar büyür (sekme/hafta şeridi etiketleri sınırlı, iOS sistem çubukları gibi) |
| Voice Control, Differentiate Without Color | Hayır (denenmedi) | |
| Captions, Audio Descriptions | Uygulanamaz | Uygulamada video yok |

### Ekran görüntüleri

- App Store Connect, yükleme ekranında hangi iPhone boyutlarının zorunlu olduğunu gösterir. Genelde büyük ekranlı bir iPhone boyutu yeterlidir; küçük ekranlar ondan türetilir.
- Önerilen 6 görüntü, sırasıyla:
  1. Ana sayfa (bugünkü tadım puanı kartı)
  2. Sonuç ekranı (büyük tadım puanı + konfeti)
  3. Damak Pasaportu (damgalar)
  4. Damak Kartı
  5. İlerleme (seviye, seri, grafik)
  6. Damak Özeti'nden bir sayfa
- Görüntülerde gerçek görünen deneme verisi olsun (en az 10–15 fincan, birkaç mekan).
- Telefonun saati 9:41, pil dolu olursa Apple tarzı temiz görünür.

---

## 3. Gizlilik politikası sayfası

- Apple, gizlilik politikası için herkese açık bir internet adresi ister.
- Hazır sayfa: `docs/gizlilik.html`. Uygulamadaki Gizlilik ekranıyla aynı konuları anlatır (veri telefonda, kamera ve fotoğraflar, bildirimler, kullanım sayıları, güncelleme sunucusu, silme) ve ek olarak çocuklar ile iletişim bölümü içerir.
- İletişim e-postası: `beratyapar4@gmail.com` (23 Kas).

Ücretsiz yayınlama seçenekleri:

1. **GitHub Pages:** Depo herkese açıksa, Ayarlar → Pages → `docs` klasörü seçilir. Adres `https://perso1224.github.io/Cupped/gizlilik.html` olur.
2. **Herhangi bir ücretsiz sayfa servisi:** Notion'da "Web'de yayınla" ya da Google Sites. Sayfanın içeriği kopyalanır.

Aynı sayfa, içinde iletişim e-postası olduğu için Destek URL'si olarak da kullanılabilir.

## 4. İngilizce mağaza metinleri (11 Ara taslak; İngilizce açılınca)

12 Ara YAPILDI (scripts/ascListing.mjs, Actions > "App Store sayfası"): en-US yerelleştirme eklendi, İngilizce ad **Cupped: Coffee Diary** ("Cupped" ve "Cupped: Coffee Journal" başka hesapta), 174 ülke açık (Çin kapalı), abonelikler 174 ülkede. Ekran görüntüleri verilmezse Türkçeninkiler kullanılır. gizlilik/koşullar: `https://perso1224.github.io/Cupped/en/privacy.html`, `.../en/terms.html`.

**Subtitle (30):** `Every cup, a palate profile`

**Promotional text (170):**
```
What did you drink today? Log your cup in seconds, see your Tasting Score, discover your palate type and fill your passport with stamps.
```

**Description:**
```
Cupped is a palate diary for coffee lovers. Log every cup in a few seconds, and over time Cupped shows you what you really like.

LOG YOUR CUP
Snap a photo (or skip it), pick the method and the place. That's it. Add tasting notes, bean origin, grams, water and grind if you like.

TASTING SCORE
Every cup gets a Tasting Score: effort, discovery and depth. Trying a new café, a different method or noting the taste raises your score.

YOUR PALATE TYPE
Fruit Explorer, Classic Master or Night Shift? Your palate type emerges from what you drink, and changes as your taste does.

PALATE PASSPORT
Every method you try earns a stamp, every palate type you discover a visa. Your places and badges live here too.

STREAKS AND RECAPS
Keep your daily streak and follow your weekly and monthly Palate Recap. At year's end, all your cups come together on your Cup Wall.

SHARE
Share your cup card, Palate Card or recap to Instagram, WhatsApp and more. Compare palates with friends using your palate code.

14 DAYS FREE, THEN CUPPED PREMIUM
Everything is free for 14 days from your first cup, no payment details needed. After that, Cupped Premium (monthly or yearly) is required to add new cups. Even without a subscription your past cups, Cup Wall and backup stay yours. The subscription renews automatically unless cancelled at least 24 hours before the end of the period; manage or cancel it in your Apple Account settings.
Terms of Use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Privacy Policy: https://perso1224.github.io/Cupped/en/privacy.html

PRIVACY FIRST
An account is optional. Without one, everything stays on your phone; if you sign in, your cups and photos are stored in an account only you can access. No ads, your data is never sold. Export or delete your data, or close your account, any time.
```

**Keywords (100):**
```
espresso,pour over,v60,barista,latte,cafe,tasting,brew,beans,streak,badges,palate,passport,diary
```

**Google Play short description (80):** `Log your cup, see your Tasting Score, discover your palate type and passport.`
