// Ölçümler (H2-H6) ve sayaçlar: yalnız bu telefonda (giriş yapılmışsa hesapla eşitlenir).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { appLabel, normalizeMetrics, type Metrics, type ShareSource } from '../metrics';
import { enqueue } from './queue';
import { readJsonStrict } from './readKey';

const METRICS_KEY = 'cupped.metrics.v1';
const COUNTERS_KEY = 'cupped.counters.v1';

export type Counters = {
  cardsGenerated: number;
  shares: number;
};

export async function loadMetrics(): Promise<Metrics> {
  try {
    return normalizeMetrics(JSON.parse((await AsyncStorage.getItem(METRICS_KEY)) ?? 'null'));
  } catch {
    return normalizeMetrics(null);
  }
}

/** Yazmadan önce okumak için: okunamazsa hata fırlatır (boş ölçümler kayıtlıların üzerine yazılmasın). */
export async function loadMetricsStrict(): Promise<Metrics> {
  return normalizeMetrics(await readJsonStrict(METRICS_KEY));
}

/** Kuyruğun İÇİNDEN çağrılır (yeniden kuyruğa girmez). */
export async function writeMetrics(m: Metrics): Promise<void> {
  await AsyncStorage.setItem(METRICS_KEY, JSON.stringify(m));
}

/** Ölçümlerin tamamını değiştirir (hesaptan geri yüklemede). */
export function replaceMetrics(m: unknown): Promise<Metrics> {
  return enqueue(async () => {
    const next = normalizeMetrics(m);
    await AsyncStorage.setItem(METRICS_KEY, JSON.stringify(next));
    return next;
  });
}

export function updateMetrics(fn: (m: Metrics) => void): Promise<Metrics> {
  return enqueue(async () => {
    const m = await loadMetricsStrict(); // okunamazsa yazılmaz (kayıt ezilmesin)
    fn(m);
    await AsyncStorage.setItem(METRICS_KEY, JSON.stringify(m));
    return m;
  });
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** H4: uygulamanın açıldığı günü kaydeder. */
export function recordActiveDay(): Promise<Metrics> {
  const k = todayKey();
  return updateMetrics((m) => {
    if (!m.activeDays.includes(k)) m.activeDays.push(k);
  });
}

/** H2: paylaşım düğmesine basıldı / paylaşım tamamlandı (hangi uygulamaya). */
export function recordShare(source: ShareSource, result: 'tap' | 'completed', activityType?: string | null, cupId?: string) {
  return updateMetrics((m) => {
    if (result === 'tap') {
      m.shareTaps[source] += 1;
      return;
    }
    m.sharesCompleted[source] += 1;
    const app = appLabel(activityType);
    m.sharesByApp[app] = (m.sharesByApp[app] ?? 0) + 1;
    if (cupId && !m.sharedCupIds.includes(cupId)) m.sharedCupIds.push(cupId);
    if (!m.firstShareAt) m.firstShareAt = new Date().toISOString();
  });
}

export async function setCounters(c: Counters): Promise<void> {
  await AsyncStorage.setItem(COUNTERS_KEY, JSON.stringify({ cardsGenerated: Number(c.cardsGenerated) || 0, shares: Number(c.shares) || 0 }));
}

export async function loadCounters(): Promise<Counters> {
  const zero: Counters = { cardsGenerated: 0, shares: 0 };
  try {
    const raw = await AsyncStorage.getItem(COUNTERS_KEY);
    const data = raw ? JSON.parse(raw) : {};
    return { cardsGenerated: Number(data.cardsGenerated) || 0, shares: Number(data.shares) || 0 };
  } catch {
    return zero;
  }
}

export function bumpCounter(name: keyof Counters): Promise<void> {
  return enqueue(async () => {
    const data = (await readJsonStrict(COUNTERS_KEY)) as Partial<Counters> | null; // okunamazsa sayaç sıfırlanmasın
    const c: Counters = { cardsGenerated: Number(data?.cardsGenerated) || 0, shares: Number(data?.shares) || 0 };
    c[name] += 1;
    await AsyncStorage.setItem(COUNTERS_KEY, JSON.stringify(c));
  });
}
