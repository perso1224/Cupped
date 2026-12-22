/**
 * Arayüz dili. İngilizce AÇIK (sahip kararı 12 Ara): telefon dili Türkçe olanlar Türkçe, diğerleri İngilizce görür.
 * Dil, uygulama açılışında bir kez seçilir. Kapatmak için false (herkes Türkçe).
 */
export const ENGLISH_ENABLED = true;

/** Telefonun dili (Hermes/RN'de Intl cihaz dilini verir; okunamazsa Türkçe varsayılır). */
function deviceLanguage(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
  } catch {
    return 'tr';
  }
}

export type Lang = 'tr' | 'en';
// Testler Türkçe metinlerle yazıldı: test ortamında (dili ne olursa olsun) Türkçe
const IN_TESTS = typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';
export const LANG: Lang = ENGLISH_ENABLED && !IN_TESTS && !deviceLanguage().startsWith('tr') ? 'en' : 'tr';
/** Sayı/tarih biçimi için yerel ayar (toLocaleString vb.). */
export const LOCALE = LANG === 'en' ? 'en-US' : 'tr-TR';
/** Saat biçimi: Türkçe "08:30", İngilizce "8:30 AM" (başta sıfır yok). */
export const HOUR: 'numeric' | '2-digit' = LANG === 'en' ? 'numeric' : '2-digit';
