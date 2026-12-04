# Hesap ve giriş planı (3 Ara 2026, sahip kararı)

## Kararlar
- Giriş **zorunlu**: Apple ile giriş + Google ile giriş (e-posta/şifre yok).
- Amaç 1: uygulama silinip yeniden kurulunca ya da telefon değişince fincanlar, fotoğraflar, rozetler, seri geri gelir (iPhone, iPad, Android aynı hesapta eşit).
- Amaç 2: **yalnız toplu istatistik** (isimsiz; ör. en çok seçilen yöntem, ortalama seri). Kişi bazında inceleme YOK.
- Fotoğraflar da hesaba yüklenir.

## Altyapı
- **Supabase**, AB bölgesi (Frankfurt). Giriş (Auth), veritabanı (Postgres), fotoğraf deposu (Storage, özel kova). Ücretsiz katmanla başlar.
- Paketler (SDK 58 uyumlu, `npx expo install` ile): `expo-apple-authentication`, `@react-native-google-signin/google-signin`, `@supabase/supabase-js`. Oturum anahtarı `expo-secure-store`'da.
- Not: docs.expo.dev bu ortamdan açılmıyor; kurulumda paketlerin kendi belgeleri okunacak.
- **Yerel kod → yeni derleme gerekir** (Apple ve Google giriş modülleri). Tek derlemede toplanacak.

## Nasıl çalışacak
- Uygulama **yerel öncelikli** kalır: her şey önce telefona yazılır, internet varken arka planda hesaba eşitlenir. İnternetsiz de fincan eklenir.
- İlk açılış: tanıtım → giriş ekranı ("Fincanların hesabında saklanır, telefon değişse de kaybolmaz") → onboarding.
- **Mevcut kullanıcılar**: güncellemeden sonra bir kez giriş ekranı + değişikliğin kısa açıklaması; telefondaki tüm fincan ve fotoğraflar hesaba aktarılır.
- Yeniden kurulumda: giriş → hesaptaki veriler indirilir.
- **RevenueCat**: kullanıcı kimliği = hesap kimliği. Abonelik cihazlar arasında geçerli olur.
- **Deneme koruması** sunucudan: deneme başlangıcı hesapta tutulur (Anahtar Zinciri'ne göre daha sağlam; Android'de de çalışır).
- **Ayarlar**: "Çıkış yap" ve "Hesabımı sil" (Apple zorunlu; tüm veri + fotoğraflar sunucudan silinir).
- Güvenlik: satır düzeyinde erişim kuralları (RLS); her kullanıcı yalnız kendi verisini okur/yazar.

## Toplu istatistik
- Supabase'te yalnız sayı döndüren görünümler (ör. yöntem dağılımı, günlük aktif, seri ortalaması). En az 10 kişilik gruplar gösterilir.
- Sahip bunları Supabase panelinden ya da basit bir sayfadan görür. Kişi bazında sorgu yazılmaz (gizlilik metnine yazılan söz).

## Yasal (yayından önce hukukçuya gösterilmeli)
- Gizlilik metni + KVKK aydınlatma metni yenilenir: hesap, sunucuda saklanan veriler (AB), fotoğraflar, toplu istatistik, silme hakkı.
- App Store gizlilik etiketleri: "Kimliğe bağlı veri" (e-posta, kullanıcı içeriği, fotoğraflar). Google Play veri güvenliği formu.
- Tanıtım filmi kuralları zaten "hesap yok" demiyor.
- Risk: Apple 5.1.1 zorunlu giriş itirazı. Gerekçe: hesapta saklama + cihazlar arası eşitleme; giriş ekranında açıkça yazılır.

## Sahibin yapacakları (sırayla, adım adım anlatılacak)
1. supabase.com hesabı, proje (bölge: Frankfurt). Proje adresi + "anon" anahtarı gönderilir (gizli değil).
2. Apple Developer: App ID'ye "Sign in with Apple" yetkisi; Supabase'e Apple bilgileri.
3. Google Cloud: OAuth istemcileri (iOS, Android, Web). Android için imza parmak izi (SHA-1) CI'dan çıkarılır.

## Aşamalar
1. Altyapı: Supabase şeması, RLS, depolama kovası, toplu görünümler (sunucu tarafı; derleme gerekmez).
2. Uygulama: giriş ekranı, oturum, eşitleme kuyruğu, fotoğraf yükleme, mevcut veriyi aktarma, çıkış/hesap silme, RevenueCat kimliği. Testler.
3. Metinler: gizlilik, aydınlatma, mağaza etiketleri.
4. Tek derleme (sahip "derlemeyi gönder" deyince) → iPhone + Android'de deneme: yeni kurulum, sil-yeniden kur, iki cihaz eşitleme, internetsiz kayıt, hesap silme.
