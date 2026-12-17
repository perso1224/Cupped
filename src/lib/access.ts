/**
 * Cupped Premium (abonelik) erişim kuralları. Ayrıntılı plan: docs/ABONELIK_PLANI.md
 *
 * - İlk fincandan itibaren TRIAL_DAYS gün her şey ücretsiz (kart istenmez).
 * - Süre bitince yeni fincan eklemek için abonelik gerekir; geçmiş ve yedek herkese açık kalır.
 * - Kurucu üyeler: abonelik yayına girmeden önce en az FOUNDER_MIN_CUPS fincan ekleyenler, yayın gününden itibaren 1 yıl ücretsiz.
 *   Yayından önce başlayıp bu sayıya ulaşmayanların 14 günlük denemesi yayın gününde başlar.
 * - Deneme süresinde her şey açık (seri kurtarma, geçmiş güne ekleme dahil): deneme = Premium'u tam denemek.
 * - SUBSCRIPTION_LAUNCH null iken abonelik kapalıdır: her şey herkese açık (bugünkü davranış).
 */

/** Abonelik yayına girince bu tarih yazılır (YYYY-MM-DD). null = kapalı. */
export const SUBSCRIPTION_LAUNCH: string | null = null;
/**
 * Ayarlar'da abonelik sayfasının önizlemesi (yayından önce tasarımı görmek için). Kapalı (sahip kararı 17 Ara):
 * uygulama ücretsiz yayınlanır; abonelik açılana kadar Premium satırı ve satın alma sayfası görünmez
 * (açıkken iPhone'da her şey ücretsizken gerçekten satın alınabiliyordu).
 */
export const PAYWALL_PREVIEW = false;
/** Abonelik sayfası açılabilir mi: abonelik açıkken ya da önizlemede. */
export const PAYWALL_ENABLED = SUBSCRIPTION_LAUNCH !== null || PAYWALL_PREVIEW;
export const TRIAL_DAYS = 14;
export const FOUNDER_DAYS = 365;
/** Kurucu üye olmak için yayından önce gereken en az fincan sayısı. */
export const FOUNDER_MIN_CUPS = 5;
/** Deneme bitmeden kaç gün önce ana sayfada uyarı çıksın. */
export const TRIAL_WARN_DAYS = 2;

export type Access =
  | { kind: 'off' }
  | { kind: 'subscribed' }
  | { kind: 'founder'; until: Date }
  | { kind: 'trial'; until: Date | null; daysLeft: number }
  | { kind: 'expired' };

const DAY = 86400000;

/**
 * Deneme başlangıcı: ilk fincanın kaydedildiği an. Fincanın üzerindeki tarih sayılmaz (geçmiş güne eklenen ilk fincan
 * ya da yüklenen eski yedek denemeyi kısaltmasın). Kayıtlı an yoksa (eski kullanıcı) en eski fincan.
 */
export function trialStart(trialStartedAt: string | null | undefined, entryDates: string[]): Date | null {
  if (trialStartedAt && !Number.isNaN(Date.parse(trialStartedAt))) return new Date(trialStartedAt);
  const times = entryDates.filter((x): x is string => !!x).map((x) => Date.parse(x)).filter((t) => !Number.isNaN(t));
  return times.length ? new Date(Math.min(...times)) : null;
}

export function accessState(opts: {
  launch?: string | null;
  start: Date | null;
  subscribed: boolean;
  /** Tüm fincanların kayıt tarihleri (kurucu üyelik için yayından önceki fincanlar sayılır). */
  entryDates?: string[];
  now?: Date;
}): Access {
  const launch = opts.launch === undefined ? SUBSCRIPTION_LAUNCH : opts.launch;
  if (!launch) return { kind: 'off' };
  if (opts.subscribed) return { kind: 'subscribed' };
  const now = opts.now ?? new Date();
  const launchAt = new Date(`${launch}T00:00:00`);
  const { start } = opts;
  if (start && start < launchAt) {
    const before = (opts.entryDates ?? []).filter((x) => Date.parse(x) < launchAt.getTime()).length;
    if (before >= FOUNDER_MIN_CUPS) {
      const until = new Date(launchAt.getTime() + FOUNDER_DAYS * DAY);
      if (now < until) return { kind: 'founder', until };
      return { kind: 'expired' };
    }
  }
  if (!start) return { kind: 'trial', until: null, daysLeft: TRIAL_DAYS };
  // Yayından önce başlayıp kurucu olamayanların denemesi yayın gününde başlar
  const from = start < launchAt ? launchAt : start;
  const until = new Date(from.getTime() + TRIAL_DAYS * DAY);
  if (now >= until) return { kind: 'expired' };
  return { kind: 'trial', until, daysLeft: Math.ceil((until.getTime() - now.getTime()) / DAY) };
}

/** Yeni fincan eklenebilir mi? */
export const canAddCups = (a: Access) => a.kind !== 'expired';
