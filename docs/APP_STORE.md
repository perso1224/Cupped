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
• Hızlı fincan kaydı (fotoğraflı ya da fotoğrafsız); form son seçimin ya da alışkanlığınla hazır gelir
• Türk kahvesinde isteğe bağlı şeker
• Tadım puanı ve damak tipi
• Damak Pasaportu: yöntem ve vize damgaları, mekanlar, rozetler
• Günlük seri, haftalık ve aylık Damak Özeti
• Damak Kartı ve paylaşım kartları
• Damak Uyumu: kod ya da QR ile; uygulaması olmayan arkadaş tarayıcıda görür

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
Cupped hesap gerektirmez; açılışta üç kısa soru sorulur, ardından "Şimdilik hesapsız devam et" ile uygulama tamamen kullanılabilir. İsteyen Apple ya da Google ile giriş yapar; fincanlar ve fotoğraflar hesapta (Supabase ve Cloudflare, AB) saklanır ve başka cihazda geri gelir. Hesap Profil > Ayarlar > "Hesabımı sil" ile uygulama içinden silinir. Kamera fincan fotoğrafı çekmek ve arkadaşının QR kodunu okutmak için kullanılır; kamera izni verilmezse "Fotoğrafsız devam et" ile kayıt yapılabilir.

English: Login is optional. After three short onboarding questions, tap "Şimdilik hesapsız devam et" (continue without an account) to use the full app. Users can optionally sign in with Apple or Google to back up and sync their cups and photos (stored in Supabase and Cloudflare, EU region). Account deletion is available in-app: Profil > Ayarlar (Profile > Settings) > Hesabımı sil (Delete my account). The camera is used to photograph your coffee and to scan a friend's QR code; if camera access is denied, tap "Fotoğrafsız devam et" (continue without photo). The UI is Turkish on Turkish-language devices and English otherwise ("Continue without an account for now", "Continue without a photo").
```

---

## 2. Sonra gerekenler: App Store'da yayın

### Metinler

**Ad (30):** `Cupped` (sahip kararı 8 Ara)

**Alt başlık (30):** `Her fincan bir damak kimliği`

Seçenekler (değiştirmek sahip kararı):

| Seçenek | Neden |
|---|---|
| `Her fincan bir damak kimliği` (şimdiki) | Marka cümlesi, tanıtımdakiyle aynı. Aramada yalnız "fincan, damak" kazandırır. |
| `Kahve günlüğü ve damak tipin` (öneri) | Ne olduğunu ilk bakışta söyler; "kahve" ve "günlüğü" alt başlıktan da aranır. |
| `Kaydet, tadını keşfet, eşleş` | Üç eylemi söyler ama "kahve" geçmez. |

**Tanıtım metni (170)** (yayından sonra da sürüm göndermeden değiştirilebilir)

```
Bugün ne içtin? Saniyeler içinde kaydet, damak tipini keşfet. Arkadaşın Cupped'ı olmasa da tarayıcıdan damak uyumunuza bakabilir.
```

**Açıklama (4000)**

```
Gerçekten hangi kahveyi seviyorsun? Fincanlarını saniyeler içinde kaydet, gör.
Damak tipini öğren; uygulaması olmayan arkadaşınla bile uyumunuza bak.
Hesap açmadan kullanabileceğin bir kahve günlüğü.

FİNCANINI KAYDET
Fotoğrafını çek (ya da fotoğrafsız devam et), yöntemi ve yeri seç. Hepsi bu. İstersen tat notları, çekirdeğin menşei, gram, su ve öğütme gibi ayrıntıları da ekle.
İlk fincandan sonra form hazır gelir: son yöntemin ve mekanın ya da alışkanlığın belli olunca o saatte genelde içtiğin. Türk kahvesinde istersen şekerini de seç. Evde geçen sefer aynı yönteme not bıraktıysan, kaydederken karşına çıkar.

TADIM PUANI
Her fincan bir tadım puanı alır: emek, keşif ve derinlik. Yeni bir kafe denemek, farklı bir yöntem seçmek ve tadı not etmek puanını yükseltir.

DAMAK TİPİN
Meyve Kaşifi mi, Klasik Usta mı, Gece Vardiyası mı? İçtiklerine göre damak tipin ortaya çıkar ve zevkin değiştikçe o da değişir.
Fincanlarına yıldız ver; yeterince puan birikince “Gerçekten sevdiğin” kartı, en çok içtiğin yöntemin en sevdiğin olup olmadığını telefonunda hesaplar.

DAMAK PASAPORTU
Denediğin her yöntem pasaportuna bir damga, keşfettiğin her damak tipi bir vize olarak işlenir. Gittiğin mekanlar ve kazandığın rozetler de burada.

SERİ VE ÖZETLER
Günlük serini koru, haftalık ve aylık Damak Özeti'ni izle. Fincan Duvarı'nda yılın her günü bir kare: o günün en yüksek puanlı fincanı.

PAYLAŞ
Fincan kartını, Damak Kartı'nı ya da özetini paylaşım menüsünden Instagram, WhatsApp ve diğer uygulamalarda paylaş. Damak kodunu, bağlantını ya da QR'ını arkadaşına gönder, Damak Uyumu'na bakın. Cupped'ı yoksa tarayıcıda üç soru cevaplar ve uyumunuzun ilk tahminini görür.

GİZLİLİK ÖNCE
Hesap açmak isteğe bağlı. Hesapsız kullanırsan fincanların ve fotoğrafların telefonunda kalır; giriş yaparsan fincanların ve fotoğrafların yalnız sana açık hesabında saklanır. Reklam yok, verin satılmaz. İstediğin zaman verilerini dışa aktarabilir, silebilir ya da hesabını kapatabilirsin.

Gizlilik Politikası: https://perso1224.github.io/Cupped/gizlilik.html
```

**Anahtar kelimeler (100)** (virgülle, boşluksuz; adda geçen kelimeler tekrar edilmez)

```
kahve,günlük,espresso,filtre,türk,kafe,barista,tadım,latte,demleme,çekirdek,kafein,v60,defter,uyum
```

"fincan" çıkarıldı (alt başlıkta var). "v60" (demleme yöntemi), "defter" (günlük yerine aranan söz), "uyum" (Damak Uyumu) eklendi.
Alt başlık `Kahve günlüğü ve damak tipin` olursa onun yerine (alt başlıktaki kelimeler tekrarlanmaz):

```
espresso,filtre,türk,kafe,barista,tadım,latte,demleme,çekirdek,fincan,kafein,v60,defter,uyum,arkadaş
```

**Destek URL'si:** `https://perso1224.github.io/Cupped/#destek`

**Pazarlama URL'si (isteğe bağlı):** `https://perso1224.github.io/Cupped/` (tanıtım sayfası, docs/index.html)

**Abonelik (App Store Connect > Abonelikler)** (SONRA: ücretsiz ilk sürümde gönderilmez): her iki plana görünen ad + açıklama (TR), inceleme ekran görüntüsü (ödeme ekranı). Uygulama içi ürünler abonelik açılacağı sürümle birlikte incelemeye gönderilir.

### App Review notu (sürüm 1.0 sayfası > Notes)

Tek kaynak: `store/review-notes.txt` (Actions > "App Store sayfası" > apply yazar). Buraya kopyası tutulmaz.

DİKKAT: "Sürüm satırına 5 kez dokun" gizli deneme bölümü MAĞAZA derlemesinde kapalıdır (IS_STORE_BUILD); notta o yol yazılmamalı.

### Kategori ve yaş

| Alan | Değer |
|---|---|
| Birincil kategori | Yemek ve İçecek |
| İkincil kategori | Yaşam Tarzı |
| Yaş sınırı | 4+ (anketteki tüm sorulara "Hayır / Yok") |
| Telif hakkı | `2026 Cupped` (sahip kararı 8 Ara) |

### Uygulama gizliliği (App Privacy anketi)

Güncel durum (24 Ara 2026, ücretsiz sürüm; abonelik açılınca RevenueCat ve satın alma geçmişi geri eklenir): giriş isteğe bağlı (Apple/Google + Supabase), hata raporu (Sentry), kendi güncelleme sunucumuz (Cloudflare). Reklam ve izleme yok. Kod değişirse bu tablo da güncellenmeli.

- **"Bu uygulamadan veri topluyor musunuz?" → Evet.** İzleme (tracking) için kullanılan veri: **yok**.

| Apple veri türü | Neden / nereye | Kimliğe bağlı mı | Amaç |
|---|---|---|---|
| İletişim Bilgileri → E-posta Adresi | Apple/Google girişi (Supabase hesabı; Apple'da gizli aktarma adresi olabilir) | Evet | Uygulama İşlevselliği |
| İletişim Bilgileri → Ad | Google/Apple girişinin hesaba yazdığı ad (Supabase) | Evet | Uygulama İşlevselliği |
| Kullanıcı İçeriği → Fotoğraflar veya Videolar | Fincan fotoğrafları (yalnız giriş yapanlarda hesaba yüklenir) | Evet | Uygulama İşlevselliği |
| Kullanıcı İçeriği → Diğer Kullanıcı İçeriği | Fincan kayıtları: yöntem, mekan adı, tat notları, notlar | Evet | Uygulama İşlevselliği |
| Tanımlayıcılar → Kullanıcı Kimliği | Hesap kimliği (Supabase) | Evet | Uygulama İşlevselliği |
| Tanımlayıcılar → Cihaz Kimliği | Güncelleme sunucusuna giden rastgele kurulum kimliği | Hayır | Uygulama İşlevselliği |
| Kullanım Verileri → Ürün Etkileşimi | Kullanım sayıları (eşitlenen ölçümler; yalnız toplu istatistik) | Evet | Analiz, Uygulama İşlevselliği |
| Tanılama → Çökme Verileri, Performans Verileri | Sentry (kişisel veri gönderimi kapalı, ekran görüntüsü yok) | Hayır | Uygulama İşlevselliği |

**Google Play "Veri güvenliği" formu:**
- Toplanan: Kişisel bilgiler (ad, e-posta adresi, kullanıcı kimliği), Fotoğraflar, Uygulama etkinliği (uygulama içi işlemler, kullanıcı içeriği), Uygulama bilgileri ve performansı (kilitlenme günlükleri), Cihaz veya diğer kimlikler.
- Amaç: Uygulama işlevselliği (+ ad, e-posta, kullanıcı kimliği için hesap yönetimi; kullanım sayıları ve kilitlenme günlükleri için analiz; performans verisi için "Tanılama"). Reklam yok.
- Paylaşılıyor mu? Hayır (Supabase, Sentry ve Cloudflare hizmet sağlayıcısıdır; Google'ın tanımına göre "paylaşım" sayılmaz).
- Aktarımda şifreli mi? Evet. Kullanıcı silme isteyebilir mi? Evet: uygulama içinde "Tüm verileri sil" ve "Hesabımı sil".
- Hesapsız kullananlarda yalnız cihaz kimliği ve çökme verisi gider; bunları kapatma seçeneği olmadığından formda **zorunlu** işaretlenir. Hesaba bağlı veriler (ad, e-posta, fotoğraf, fincan) isteğe bağlıdır.
- Sağlık beyanı formu (Health apps declaration) sağlık özelliği olmasa da doldurulur: "yok"; kafein yalnız tahmindir.

### Google Play mağaza kaydı (Play Console hesabı 14 Ara haftası)

**Uygulama adı (30):** `Cupped: Kahve Günlüğü`

**Kısa açıklama (80):** `Kahveni kaydet, damak tipini gör, arkadaşınla damak uyumuna bak.`

**Tam açıklama (4000):** App Store açıklamasının aynısı (17 Ara: ücretsiz yayın, abonelik paragrafı çıkarıldı; abonelik açılınca geri eklenir: "Google Play > Ödemeler ve abonelikler bölümünden" ve Kullanım Koşulları `https://perso1224.github.io/Cupped/kosullar.html`).

| Alan | Değer |
|---|---|
| Kategori | Yemek ve İçecek |
| Etiketler | Kahve, Günlük, Yemek ve içecek |
| İçerik derecelendirmesi (IARC anketi) | Hepsi "Hayır" → 3+ / Herkes |
| Hedef kitle | 18+ (çocuklara yönelik değil; "Aileler" programı yok) |
| Reklam içeriyor mu | Hayır |
| Uygulama erişimi (inceleme) | Tüm özellikler hesapsız açık; giriş isteğe bağlı |
| Gizlilik politikası | `https://perso1224.github.io/Cupped/gizlilik.html` |
| Hesap silme bağlantısı | Uygulama içi: Profil > Ayarlar > Hesabımı sil; web: `https://perso1224.github.io/Cupped/hesap-silme.html` (EN: `.../en/delete-account.html`) |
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

Options (the owner decides; the value in `scripts/ascListing.mjs` must match):

| Option | Why |
|---|---|
| `Every cup, a palate profile` (current) | Brand line. Adds only "cup, palate, profile" to search. |
| `Tasting log & palate match` (suggested) | Says both things the app does; adds "tasting, log, match". |
| `Rate cups, find your taste` | Leads with the benefit of star ratings. |

**Promotional text (170):**
```
What did you drink today? Log it in seconds and find your palate type. A friend without the app can check your Palate Match in their browser.
```

**Description:**
```
Which coffee do you really like? Log your cups in seconds and find out.
Get your palate type and compare it with a friend, even one without the app.
A coffee diary that works without an account.

LOG YOUR CUP
Snap a photo (or skip it), pick the method and the place. That's it. Add tasting notes, bean origin, grams, water and grind if you like.
After your first cup the form comes pre-filled: your last method and place, or, once a habit is clear, what you usually drink at that time of day. Drinking Turkish coffee? Note the sugar if you like. At home, a note you left last time for the same method shows up as you log.

TASTING SCORE
Every cup gets a Tasting Score: effort, discovery and depth. Trying a new café, a different method or noting the taste raises your score.

YOUR PALATE TYPE
Fruit Explorer, Classic Master or Night Shift? Your palate type emerges from what you drink, and changes as your taste does.
Rate your cups with stars: once there are enough ratings, the “What you really like” card works out on your phone whether your usual is also your favorite.

PALATE PASSPORT
Every method you try earns a stamp, every palate type you discover a visa. Your places and badges live here too.

STREAKS AND RECAPS
Keep your daily streak and follow your weekly and monthly Palate Recap. On your Cup Wall, every day of the year is a square: that day's highest-scoring cup.

SHARE
Share your cup card, Palate Card or recap to Instagram, WhatsApp and more. Send a friend your palate code, link or QR for a Palate Match. Without Cupped, they answer three questions in their browser and get a first guess of how your tastes match.

PRIVACY FIRST
An account is optional. Without one, your cups and photos stay on your phone; if you sign in, your cups and photos are stored in an account only you can access. No ads, your data is never sold. Export or delete your data, or close your account, any time.

Privacy Policy: https://perso1224.github.io/Cupped/en/privacy.html
```

**Keywords (100):**
```
espresso,pour over,v60,barista,latte,cafe,tasting,brew,beans,turkish,journal,match,streak,passport
```

"diary" (in the name) and "palate" (in the subtitle) were repeats, so they are out; "badges" made room. Added "v60", "turkish" (sugar choice), "journal" (searched instead of diary) and "match". If the subtitle becomes `Tasting log & palate match`, swap `tasting` and `match` for `badges,tracker`.

**Google Play short description (80):** `Log your coffee, get your palate type and compare tastes with a friend.`
