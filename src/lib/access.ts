/**
 * Cupped Premium (abonelik) erişim kuralları. Ayrıntılı plan: docs/ABONELIK_PLANI.md
 *
 * - İlk fincandan itibaren TRIAL_DAYS gün her şey ücretsiz (kart istenmez).
 * - Süre bitince yeni fincan eklemek için abonelik gerekir; geçmiş ve yedek herkese açık kalır.
 * - Kurucu üyeler: abonelik yayına girmeden önce fincan eklemeye başlayanlar, yayın gününden itibaren 1 yıl ücretsiz.
 * - SUBSCRIPTION_LAUNCH null iken abonelik kapalıdır: her şey herkese açık (bugünkü davranış).
 */

/** Abonelik yayına girince bu tarih yazılır (YYYY-MM-DD). null = kapalı. */
export const SUBSCRIPTION_LAUNCH: string | null = null;
/** Ayarlar'da abonelik sayfasının önizlemesi (yayından önce tasarımı görmek için). */
export const PAYWALL_PREVIEW = true;
export const TRIAL_DAYS = 14;
export const FOUNDER_DAYS = 365;
/** Deneme bitmeden kaç gün önce ana sayfada uyarı çıksın. */
export const TRIAL_WARN_DAYS = 2;

export type Access =
  | { kind: 'off' }
  | { kind: 'subscribed' }
  | { kind: 'founder'; until: Date }
  | { kind: 'trial'; until: Date | null; daysLeft: number }
  | { kind: 'expired' };

const DAY = 86400000;

/** Deneme başlangıcı: kayıtlı an, yoksa (eski kullanıcı) en eski fincan. */
export function trialStart(trialStartedAt: string | null | undefined, entryDates: string[]): Date | null {
  const times = [trialStartedAt, ...entryDates].filter((x): x is string => !!x).map((x) => Date.parse(x)).filter((t) => !Number.isNaN(t));
  return times.length ? new Date(Math.min(...times)) : null;
}

export function accessState(opts: {
  launch?: string | null;
  start: Date | null;
  subscribed: boolean;
  now?: Date;
}): Access {
  const launch = opts.launch === undefined ? SUBSCRIPTION_LAUNCH : opts.launch;
  if (!launch) return { kind: 'off' };
  if (opts.subscribed) return { kind: 'subscribed' };
  const now = opts.now ?? new Date();
  const launchAt = new Date(`${launch}T00:00:00`);
  const { start } = opts;
  if (start && start < launchAt) {
    const until = new Date(launchAt.getTime() + FOUNDER_DAYS * DAY);
    if (now < until) return { kind: 'founder', until };
    return { kind: 'expired' };
  }
  if (!start) return { kind: 'trial', until: null, daysLeft: TRIAL_DAYS };
  const until = new Date(start.getTime() + TRIAL_DAYS * DAY);
  if (now >= until) return { kind: 'expired' };
  return { kind: 'trial', until, daysLeft: Math.ceil((until.getTime() - now.getTime()) / DAY) };
}

/** Yeni fincan eklenebilir mi? */
export const canAddCups = (a: Access) => a.kind !== 'expired';
