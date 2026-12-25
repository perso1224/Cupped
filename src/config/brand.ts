import { LANG } from '../i18n/lang';
// Marka adı tek yerden değişir.
/** Gizlilik politikası (GitHub Pages, docs/gizlilik.html). */
export const PRIVACY_URL = LANG === 'en' ? 'https://perso1224.github.io/Cupped/en/privacy.html' : 'https://perso1224.github.io/Cupped/gizlilik.html';
/** Kullanım koşulları (Android ödeme ekranı; iOS'ta Apple'ın standart sözleşmesi). */
export const TERMS_URL = LANG === 'en' ? 'https://perso1224.github.io/Cupped/en/terms.html' : 'https://perso1224.github.io/Cupped/kosullar.html';

/**
 * Damak Uyumu bağlantısı (docs/uyum.html, docs/en/match.html): Cupped'ı olmayan da tarayıcıda uyumu görür, olan
 * sayfadaki düğmeyle uygulamayı açar. Kod '#' sonrasında: sunucuya gönderilmez.
 */
export const matchLink = (code: string) => `https://perso1224.github.io/Cupped/${LANG === 'en' ? 'en/match.html' : 'uyum.html'}#${code}`;

export const BRAND = {
  name: 'Cupped',
  // Paylaşımlardaki indirme linki: tanıtım sayfası (docs/index.html). Mağaza linkleri yayından sonra oraya konur;
  // böylece paylaşılmış eski mesajlar da doğru yere gider (iPhone ve Android için tek link).
  storeUrl: 'https://perso1224.github.io/Cupped/',
  // Ayarlar > Bize yaz ve gizlilik sayfasındaki destek adresi
  supportEmail: 'beratyapar4@gmail.com',
} as const;

/**
 * Instagram Hikayesi'ne doğrudan paylaşım. Instagram, paylaşan uygulamanın Meta (Facebook) uygulama kimliğini ister.
 * Kimlik: developers.facebook.com → Uygulamalarım → uygulama → Uygulama Kimliği (yalnızca rakamlar).
 * Boşken bu seçenek görünmez; paylaşım her zamanki paylaşım menüsüyle yapılır.
 * Bu bir sır değildir (her paylaşımda Instagram'a gönderilir); kodda durabilir ve anlık güncellemeyle değiştirilebilir.
 */
export const INSTAGRAM = {
  appId: '1343773407830648',
} as const;

/** Açılıp kapatılabilen bölümler. */
export const FEATURES = {
  /** Cupped Kulüp tanıtım kartı (Profil). Kurucu kararıyla askıda (22 Kas). true yapınca geri gelir. */
  club: false,
} as const;

/**
 * Hesap altyapısı (docs/GIRIS_PLANI.md). Hiçbiri sır değildir: yayımlanabilir anahtar ve OAuth istemci kimlikleri
 * uygulamanın içinde durmak üzere tasarlanmıştır; güvenlik Supabase'teki satır kurallarıyla (RLS) sağlanır.
 */
export const ACCOUNT = {
  supabaseUrl: 'https://nmncminwyykxtljeareb.supabase.co',
  supabaseKey: 'sb_publishable_P16lwaP1etRZwuKXXCS--A_FiFy-5GH',
  googleWebClientId: '250110347197-hgsm7n377b72kqk71t28t769tktr9lhv.apps.googleusercontent.com',
  googleIosClientId: '250110347197-12ke64693ms2qg5clk957knp0fmcg875.apps.googleusercontent.com',
  /** Fotoğraf deposu (Cloudflare R2, updates-server/photos.js): yükleme/indirme/silme. */
  photosUrl: 'https://cupped-updates.beratyapar4.workers.dev/photos',
  /** Kovanın dosya sınırı (supabase/migrations/0001_hesap.sql file_size_limit). */
  photoMaxBytes: 5242880,
} as const;
