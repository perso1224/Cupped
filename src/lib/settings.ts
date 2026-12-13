/** Kullanıcı ayarları (sadece bu telefonda). Saf model + doğrulama; kayıt storage.ts'te. */
import { LANG } from '../i18n/lang';

export type Settings = {
  haptics: boolean; // titreşimler
  reduceMotion: boolean; // uygulama içi animasyonları azalt (sistem ayarına ek)
  reminderHour: number; // hatırlatma saati
  reminderMinute: number;
  caffeineRef: number; // günlük kafein referansı (mg)
  showCaffeine: boolean; // ana sayfada kafein sayfası
  notifyStreak: boolean; // seri tehlikede bildirimi
  notifyWeekly: boolean; // Pazar akşamı haftalık özet
  notifyMonthly: boolean; // ayın 1'i aylık özet
  notifyComeback: boolean; // uzun aradan sonra "geri dön"
};

export const DEFAULT_SETTINGS: Settings = {
  haptics: true,
  reduceMotion: false,
  reminderHour: 20,
  reminderMinute: 30,
  caffeineRef: 400,
  showCaffeine: true,
  notifyStreak: true,
  notifyWeekly: true,
  notifyMonthly: true,
  notifyComeback: true,
};

/** Ayarlar ekranındaki seçenekler. */
export const REMINDER_TIMES: [number, number][] = [
  [9, 0],
  [13, 0],
  [17, 30],
  [20, 30],
  [22, 0],
];
export const CAFFEINE_REFS = [200, 300, 400];

export function normalizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>;
  const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
  const int = (v: unknown, d: number, min: number, max: number) => {
    const n = Number(v);
    return Number.isInteger(n) && n >= min && n <= max ? n : d;
  };
  return {
    haptics: bool(r.haptics, DEFAULT_SETTINGS.haptics),
    reduceMotion: bool(r.reduceMotion, DEFAULT_SETTINGS.reduceMotion),
    reminderHour: int(r.reminderHour, DEFAULT_SETTINGS.reminderHour, 0, 23),
    reminderMinute: int(r.reminderMinute, DEFAULT_SETTINGS.reminderMinute, 0, 59),
    caffeineRef: int(r.caffeineRef, DEFAULT_SETTINGS.caffeineRef, 50, 1000),
    showCaffeine: bool(r.showCaffeine, DEFAULT_SETTINGS.showCaffeine),
    notifyStreak: bool(r.notifyStreak, DEFAULT_SETTINGS.notifyStreak),
    notifyWeekly: bool(r.notifyWeekly, DEFAULT_SETTINGS.notifyWeekly),
    notifyMonthly: bool(r.notifyMonthly, DEFAULT_SETTINGS.notifyMonthly),
    notifyComeback: bool(r.notifyComeback, DEFAULT_SETTINGS.notifyComeback),
  };
}

/** Saat etiketi: Türkçede 24 saat ("20:30"), İngilizcede 12 saat ("8:30 PM"). */
export function timeLabel(h: number, m: number, lang: 'tr' | 'en' = LANG): string {
  const mm = String(m).padStart(2, '0');
  if (lang === 'en') return `${((h + 11) % 12) + 1}:${mm} ${h < 12 ? 'AM' : 'PM'}`;
  return `${String(h).padStart(2, '0')}:${mm}`;
}
