import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cupsByDay } from './calendar';
import { cupDate, utcOffsetAt } from './cupDay';
import { parseEntries } from './entries';
import { dailyNudge } from './home';
import { insights, onThisDay } from './insights';
import { notificationPlan } from './notifyPlan';
import { addDays, badgeProgress, coffeeTime, currentStreak, dayKey, longestStreak, periodRange, periodReport, rescuableStreak, scoreTrend, weekStrip, yearWall } from './progress';
import { entryHash, planMerge } from './syncMerge';
import { METHODS, NOTES, type CupEntry } from './types';
import { buildWidgetData } from './widgetData';
import { buildWrapped } from './wrapped';

let store: CupEntry[] = [];
vi.mock('./reminders', () => ({ refreshReminder: () => {} }));
vi.mock('./storage', () => ({
  loadEntries: async () => store,
  loadMetrics: async () => ({ trialStartedAt: '2026-01-01T00:00:00.000Z', celebratedBadges: [], lastEvolutionAt: null }),
  updateMetrics: async () => {},
  newId: () => 'yeni',
  saveEntry: async (e: CupEntry) => void (store = [e, ...store]),
  updateEntry: async (e: CupEntry) => void (store = store.map((x) => (x.id === e.id ? e : x))),
  persistPhoto: async () => null,
  discardPhoto: () => {},
}));
const { createCup, editCup } = await import('./cupSave');

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const home = env.TZ;
/** Telefon başka dilimde. */
const fly = (tz: string) => void (env.TZ = tz);
const IST = 'Europe/Istanbul', NY = 'America/New_York', TOKYO = 'Asia/Tokyo', LA = 'America/Los_Angeles';
beforeEach(() => fly(IST));
afterEach(() => {
  vi.useRealTimers();
  if (home === undefined) delete env.TZ;
  else env.TZ = home;
});

const base = { photoUri: null, method: 'filter', placeName: null, venueKind: 'home', notes: [], origin: null, score: 60, parts: { base: 40, effort: 20, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'x' } as const;
/** O an telefonun bulunduğu yerin saatiyle içilen fincan. `old`: alan eklenmeden önceki kayıt. */
function drink(y: number, m: number, d: number, h: number, min = 0, old = false): CupEntry {
  const createdAt = new Date(y, m - 1, d, h, min).toISOString();
  return { ...base, notes: [], parts: { ...base.parts }, id: `${createdAt}`, createdAt, ...(old ? {} : { utcOffset: utcOffsetAt(createdAt) }) };
}

describe('fincanın günü: içildiği yerin günü', () => {
  it('gece içen: New York dönüşü seri kopmaz, takvimde gün boş kalmaz', () => {
    const trip = (old: boolean) => {
      const l: CupEntry[] = [];
      for (let d = 1; d <= 12; d++) {
        fly(d >= 5 && d <= 8 ? NY : IST);
        l.unshift(drink(2026, 11, d, 22, 30, old));
      }
      fly(IST);
      return l;
    };
    const now = () => new Date(2026, 10, 12, 23);
    const [was, is] = [trip(true), trip(false)];
    expect(currentStreak(was, now())).toBe(7); // bugüne kadarki hata: eski fincanlarda davranış aynı kalır
    expect(currentStreak(is, now())).toBe(12);
    expect(longestStreak(is)).toBe(12);
    expect(cupsByDay(is).size).toBe(12);
    expect(buildWidgetData(is, now()).streak).toBe(12);
    expect(coffeeTime(is)).toEqual({ part: 'evening', hour: 22 });
  });

  it('sabah içen: New York\'tayken evdeki fincanlar bir gün geri kaymaz', () => {
    const l = [1, 2, 3, 4].map((d) => drink(2026, 11, d, 6)).reverse();
    fly(NY);
    l.unshift(drink(2026, 11, 5, 6));
    expect(currentStreak(l, new Date(2026, 10, 5, 12))).toBe(5);
    expect(weekStrip(l, new Date(2026, 10, 5, 12)).filter((d) => d.best !== null).map((d) => d.key)).toEqual(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05']);
  });

  it('eski fincanla yeni fincan karışıkken seri sürer', () => {
    const l = [drink(2026, 11, 1, 9, 0, true), drink(2026, 11, 2, 9, 0, true), drink(2026, 11, 3, 23, 30)];
    fly(TOKYO);
    l.push(drink(2026, 11, 4, 22));
    expect(currentStreak(l, new Date(2026, 10, 4, 23))).toBe(4);
  });

  it('tarih çizgisini doğuya geçince "yarınki" fincan seriyi ve widget\'ı sıfırlamaz', () => {
    fly(TOKYO);
    const l = [drink(2026, 11, 23, 9), drink(2026, 11, 24, 9), drink(2026, 11, 25, 0, 20)].reverse();
    fly(LA);
    const now = new Date(2026, 10, 24, 18);
    expect(currentStreak(l, now)).toBe(2);
    expect(buildWidgetData(l, now)).toMatchObject({ streak: 2, streakDay: '2026-11-24' });
    expect(buildWidgetData(l, addDays(now, 1))).toMatchObject({ streak: 3, streakDay: '2026-11-25' });
  });

  it('fark yoksa, geçersizse ya da aynıysa createdAt ile birebir aynı', () => {
    const e = drink(2026, 11, 3, 23, 30, true);
    for (const utcOffset of [undefined, null, 'x', NaN, 99999, 180]) expect(cupDate({ ...e, utcOffset } as CupEntry).toISOString()).toBe(e.createdAt);
    // Yaz saati: aynı şehirde yazın içilen fincan kışın da aynı saati gösterir
    fly('Europe/London');
    const s = drink(2026, 7, 1, 23, 30);
    expect(s.utcOffset).toBe(60);
    expect(cupDate(s).toISOString()).toBe(s.createdAt);
    fly(TOKYO);
    expect([dayKey(cupDate(s)), cupDate(s).getHours(), cupDate(s).getMinutes()]).toEqual(['2026-07-01', 23, 30]);
  });
});

describe('kayıt ve düzenleme', () => {
  const form = { method: 'filter', where: { kind: 'home' }, notes: [], origin: '', dose: '', water: '', grind: null, note: '', rating: null, when: 'now', photo: null, photoWidth: undefined, photoCheck: null, openedAt: 0 } as const;
  const f = (over: object) => ({ ...form, notes: [], ...over }) as unknown as Parameters<typeof editCup>[1];

  it('yeni fincana o günün farkı yazılır (dün yaz saatiyse dünkü)', async () => {
    fly(NY);
    vi.useFakeTimers({ now: new Date(2026, 10, 1, 12), toFake: ['Date'] }); // 1 Kas 02:00'de kış saatine geçildi
    store = [];
    await createCup(f({ when: 'yesterday' }));
    expect(store[0]).toMatchObject({ createdAt: '2026-10-31T16:00:00.000Z', utcOffset: -240 });
    store = [];
    await createCup(f({}));
    expect(store[0].utcOffset).toBe(-300);
  });

  it('yıldız/not düzenlemesi günü değiştirmez; gün değişince saat korunur, fark yenilenir', async () => {
    fly(NY);
    const orig = drink(2026, 11, 3, 22, 30);
    fly(IST);
    vi.useFakeTimers({ now: new Date(2026, 10, 6, 12), toFake: ['Date'] });
    store = [orig];
    await editCup(orig, f({ rating: 5, photoChanged: false, dateChanged: false }));
    expect(store[0]).toMatchObject({ createdAt: orig.createdAt, utcOffset: -300, rating: 5 });
    await editCup(orig, f({ when: 'yesterday', photoChanged: false, dateChanged: true }));
    expect(store[0].utcOffset).toBe(180);
    expect(store[0].createdAt).toBe(new Date(2026, 10, 5, 22, 30).toISOString());
  });
});

describe('eşitleme ve yedek', () => {
  it('eski fincana alan eklenmez: özet değişmez, hiçbir fincan yeniden yüklenmez', () => {
    const e = drink(2026, 11, 3, 9, 0, true);
    const [n] = parseEntries(JSON.stringify([e]));
    expect('utcOffset' in n).toBe(false);
    expect(entryHash(n)).toBe('y76nrd.9i');
  });

  it('alan yedekten ve hesaptan olduğu gibi geçer; iki taraf aynıysa yazma olmaz', () => {
    const [n] = parseEntries(JSON.stringify([drink(2026, 11, 3, 9)]));
    expect(n.utcOffset).toBe(180);
    const plan = planMerge([n], [{ id: n.id, data: JSON.parse(JSON.stringify(n)), deleted: false }], {});
    expect([plan.upload, plan.download]).toEqual([[], []]);
    expect(planMerge([n], [{ id: n.id, data: n, deleted: false }], plan.known).upload).toEqual([]);
  });

  it('alanı bilmeyen eski sürüm günü değiştirirse fincan yeni günde kalır', () => {
    fly('Europe/London');
    const e = drink(2026, 3, 28, 9); // fark 0; ertesi gün yaz saati başlar
    const moved = { ...e, createdAt: new Date(2026, 2, 30, 9).toISOString() }; // eski sürüm: fark 0 olarak kalır
    expect(dayKey(cupDate(moved))).toBe('2026-03-30');
  });
});

describe('perfEquivalence: farklı dilimlerdeki fincanlar = aynı yerel saatlerde evde içilmiş fincanlar', () => {
  it('rastgele geziler', () => {
    let x = 11;
    const r = (n: number) => ((x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff) >>> 8) % n;
    for (let seed = 0; seed < 120; seed++) {
      const away = [NY, TOKYO, LA, 'Europe/London', 'Asia/Kolkata'][r(5)];
      const [y, m, d0, n] = [2026, 1 + r(12), 1 + r(28), 10 + r(50)];
      const from = r(n);
      const wall: [number, number][] = Array.from({ length: n }, (_, i) => [i, 4 + r(20)]);
      const rest = wall.map(() => ({ method: METHODS[r(METHODS.length)], score: r(101), placeName: r(2) ? `Kafe ${r(9)}` : null, venueKind: 'independent' as const, notes: r(2) ? [NOTES[r(NOTES.length)]] : [], photoUri: r(3) ? null : 'cups/a.jpg' }));
      const build = (travel: boolean) => wall.flatMap(([i, h], j) => {
        if (j % 7 === 3) return []; // arada boş gün
        fly(travel && i >= from && i < from + 6 ? away : IST);
        const e = { ...drink(y, m, d0 + i, h, j, !travel), ...rest[j], id: `c${j}` };
        fly(IST);
        return [e];
      });
      const [trip, same] = [build(true), build(false)];
      // Sıra (createdAt) iki listede aynıysa karşılaştırılır; aynı gün iki dilimde fincan yok, sıra zaten korunur
      expect(trip.map((e) => e.id)).toEqual([...trip].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((e) => e.id));
      const now = new Date(y, m - 1, d0 + n - 1 + r(2), 23, 59);
      const all = (l: CupEntry[]) => {
        const at = (e: CupEntry | null | undefined) => e?.id ?? null;
        const w = buildWidgetData(l, now);
        return JSON.parse(JSON.stringify({
          s: [currentStreak(l, now), longestStreak(l), rescuableStreak(l, now), coffeeTime(l), weekStrip(l, now), badgeProgress(l, now), dailyNudge(l, now)],
          t: [insights(l, now), at(onThisDay(l, now)?.entry), scoreTrend(l, '1m', now), scoreTrend(l, 'all', now), notificationPlan(l, { daily: true, streak: true, weekly: true, monthly: true, comeback: true }, now, 20, 30)],
          p: (['week', 'month', 'year'] as const).flatMap((k) => [0, -1].map((o) => {
            const { start, end } = periodRange(k, o, now);
            const rep = periodReport(l, start, end);
            return [{ ...rep, best: at(rep.best) }, buildWrapped(l, start, end).map((s) => (s.kind === 'best' ? at(s.entry) : s))];
          })),
          c: [...cupsByDay(l)].map(([k, es]) => [k, es.map(at)]),
          y: yearWall(l, y, now).flat().map((x) => at(x.best)),
          w: { ...w, last: null },
        }));
      };
      expect({ seed, away, ...all(trip) }).toEqual({ seed, away, ...all(same) });
    }
  });
});
