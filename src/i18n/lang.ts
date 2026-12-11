/**
 * Arayüz dili. İngilizce hazır ama KAPALI (sahip kararı bekliyor): ENGLISH_ENABLED false iken herkes Türkçe görür.
 * Açılınca yalnız telefon dili Türkçe olmayanlar İngilizce görür. Dil, uygulama açılışında bir kez seçilir.
 */
export const ENGLISH_ENABLED = false;

/** Telefonun dili (Hermes/RN'de Intl cihaz dilini verir; okunamazsa Türkçe varsayılır). */
function deviceLanguage(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
  } catch {
    return 'tr';
  }
}

export type Lang = 'tr' | 'en';
export const LANG: Lang = ENGLISH_ENABLED && !deviceLanguage().startsWith('tr') ? 'en' : 'tr';
/** Sayı/tarih biçimi için yerel ayar (toLocaleString vb.). */
export const LOCALE = LANG === 'en' ? 'en-US' : 'tr-TR';
