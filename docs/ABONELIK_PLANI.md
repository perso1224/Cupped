# Cupped Premium: abonelik planı (30 Kas 2026, sahip onayladı)

## Kurallar
- İlk fincandan itibaren 14 gün her şey ücretsiz, kart istenmez.
- Süre bitince yeni fincan eklemek için abonelik gerekir (paywall, fincan eklerken çıkar). Geçmiş, yedek ve düzenleme açık kalır.
- Tek paket: abonelik her şeyi açar (seri kurtarma, geriye tarihli ekleme, damak tipi, duvar, yıl özeti, widget, kartlar). 14 günlük deneme de hepsini açar (Premium'u tam denesin); deneme bitince yeni fincan (seri kurtarma dahil) aboneliğe bağlı.
- Kurucu üye: yayından önce en az 5 fincan (FOUNDER_MIN_CUPS) → yayından itibaren 1 yıl ücretsiz. Daha az fincanı olanın 14 günlük denemesi yayın gününde başlar.
- Deneme bitmeden 2 gün önce ana sayfada uyarı kartı.
- Planlar: aylık ~79,99 TL, yıllık ~499,99 TL (varsayılan seçili). Diğer ülkeler 3,99 $ / 24,99 $. Haftalık ve ömür boyu yok.
- Apple Küçük İşletme Programı (%15). Önce iPhone/iPad; Android Play Store'a taşınınca.

## Kod (yapıldı)
- `src/lib/access.ts`: kurallar. `SUBSCRIPTION_LAUNCH = null` iken abonelik kapalı (herkes ücretsiz). `PAYWALL_PREVIEW`: Ayarlar'da önizleme satırı.
- `src/lib/purchases.ts`: RevenueCat köprüsü (yalnız iOS). Son abonelik durumu telefonda saklanır, açılışta durum bilinene kadar kimse engellenmez. Satın alma/geri yükleme sonuçları ayrı mesajlarla (beklemede, bağlantı yok, ödeme alındı ama görünmüyor).
- `src/app/paywall.tsx`: abonelik sayfası (geri yükle, yenileme açıklaması, koşullar ve gizlilik bağlantıları).
- Kapılar: `new.tsx` (deneme bitti → paywall), ana sayfa uyarı kartı, Ayarlar satırı.
- `metrics.trialStartedAt`: deneme başlangıcı (ilk kayıt). Eski kullanıcıda en eski fincan.

## Sıradaki adımlar
1. Sahip: App Store Connect'te abonelik grubu "Cupped Premium" + ürünler `cupped_premium_monthly`, `cupped_premium_annual` (fiyatlar yukarıda, Türkiye ayrı fiyat). Küçük İşletme Programı başvurusu.
2. Sahip: RevenueCat hesabı, iOS uygulaması, App Store Connect bağlantısı (uygulama içi satın alma anahtarı), entitlement `premium`, offering `default` (annual + monthly paketleri). iOS public SDK anahtarını Claude'a ver.
3. Claude: `react-native-purchases` 11.1.0 kuruldu (30 Kas), `purchases.ts` bağlı (yalnız iOS; herhangi bir etkin yetki = abone). Sahip: RevenueCat Product catalog'da App Store ürünlerini içe aktar, Premium yetkisine ve default offering paketlerine (Monthly/Yearly) bağla; sonra sandbox testi.
4. Yayın: `SUBSCRIPTION_LAUNCH` tarihini yaz, `PAYWALL_PREVIEW` kapat, App Store incelemesine abonelikle birlikte gönder.
5. Android: Play Console hesabı, Play Store'a yükleme, Google ürünleri ve RevenueCat Android anahtarı.

## Bilinen sınırlar
- "Tüm verileri sil" deneme başlangıcını da sıfırlar (yerel veri; sunucu yok). Kabul edildi.
