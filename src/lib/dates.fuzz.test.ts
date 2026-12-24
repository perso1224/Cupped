import { describe, expect, it } from 'vitest';
import { dailyNudge } from './home';
import { insights } from './insights';
import { MAX_PER_DAY, notificationPlan, targetHref } from './notifyPlan';
import { addDays, badgeProgress, currentStreak, dayKey, longestStreak, periodRange, periodReport, yearWall } from './progress';
import { METHODS, NOTES, type CupEntry } from './types';
import { buildWidgetData } from './widgetData';
import { buildWrapped } from './wrapped';

// Rastgele geçmiş ve rastgele "şimdi" (yılbaşı, 29 Şubat, saat değişimi günleri dahil): tarih hesapları birbiriyle çelişmemeli.
function rng(seed: number) {
  let x = seed;
  return (n: number) => {
    x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff;
    return (x >>> 8) % n;
  };
}
const SPECIAL = ['2026-12-31T23:59:30', '2027-01-01T00:00:30', '2028-02-29T10:00:00', '2027-03-28T03:30:00', '2027-03-14T02:30:00', '2026-10-25T02:30:00', '2027-01-03T18:59:00', '2027-02-01T10:59:00', '2027-02-01T11:00:00'];

describe('rastgele tarihler', () => {
  it('seri, bildirim, widget, özet ve duvar tutarlı', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const r = rng(seed);
      const now = seed % 2 ? new Date(SPECIAL[r(SPECIAL.length)]) : new Date(2026, 9, 1 + r(500), r(24), r(60));
      const dense = r(3); // sık / orta / seyrek
      const list: CupEntry[] = Array.from({ length: r(40) }, (_, i) => {
        const home = r(2) === 0;
        const d = addDays(now, -r([12, 60, 700][dense]));
        const at = new Date(Math.min(now.getTime(), new Date(d.getFullYear(), d.getMonth(), d.getDate(), r(24), r(60), i).getTime()));
        return { id: `c${i}`, createdAt: at.toISOString(), photoUri: null, method: METHODS[r(METHODS.length)], placeName: home ? null : `Kafe ${r(5)}`, venueKind: home ? 'home' : 'independent', notes: r(2) ? [NOTES[r(NOTES.length)]] : [], origin: null, score: r(101), parts: { base: 40, effort: 0, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'floral_explorer' } as CupEntry;
      }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const days = new Set(list.map((e) => dayKey(new Date(e.createdAt))));

      // Seri: basit sayımla aynı (bugün boşsa dünden sayılır); en uzun seriden büyük olamaz
      let n = 0;
      for (let d = days.has(dayKey(now)) ? now : addDays(now, -1); days.has(dayKey(d)); d = addDays(d, -1)) n++;
      expect({ seed, s: currentStreak(list, now) }).toEqual({ seed, s: n });
      expect(longestStreak(list)).toBeGreaterThanOrEqual(n);

      // Widget: son fincan günü bugün/dün ise aynı seri
      const w = buildWidgetData(list, now);
      if (w.streakDay === dayKey(now) || w.streakDay === dayKey(addDays(now, -1))) expect({ seed, w: w.streak }).toEqual({ seed, w: n });
      expect(w.wall).toHaveLength(182);
      expect(Object.values(w.days).reduce((s, d) => s + d[0], 0)).toBe(list.filter((e) => dayKey(new Date(e.createdAt)) >= dayKey(addDays(now, -13))).length);

      // Bildirim: hepsi gelecekte, günde en fazla 2, iPhone sınırının (64) çok altında, açılacak adres geçerli
      const plan = notificationPlan(list, { daily: r(2) === 0, streak: true, weekly: true, monthly: true, comeback: true }, now, r(24), r(60));
      const per = new Map<string, number>();
      for (const p of plan) {
        expect({ seed, ok: p.at.getTime() > now.getTime() }).toEqual({ seed, ok: true });
        per.set(dayKey(p.at), (per.get(dayKey(p.at)) ?? 0) + 1);
        expect(p.body + p.title).not.toMatch(/undefined|NaN|null/);
        expect(targetHref(p.target, new Date(p.at.getTime() + r(48) * 3600000))).toMatch(/^\/(new|progress|wrapped\?period=(week|month|year)&offset=(0|-1))?$/);
      }
      expect(Math.max(0, ...per.values())).toBeLessThanOrEqual(MAX_PER_DAY);
      expect(plan.length).toBeLessThan(30);

      // Özetler ve rapor aynı fincanları sayar; duvarda her gün bir kez
      for (const kind of ['week', 'month', 'year'] as const)
        for (const off of [0, -1]) {
          const { start, end } = periodRange(kind, off, now);
          const cups = list.filter((e) => new Date(e.createdAt) >= start && new Date(e.createdAt) < end).length;
          const slides = buildWrapped(list, start, end);
          const c = slides.find((s) => s.kind === 'cups');
          expect({ seed, kind, off, n: c && 'cups' in c ? c.cups : 0 }).toEqual({ seed, kind, off, n: cups });
          expect(periodReport(list, start, end).cups).toBe(cups);
          expect(JSON.stringify(slides)).not.toMatch(/null,"visits"|NaN/);
        }
      const y = now.getFullYear();
      const wall = yearWall(list, y, now);
      expect(wall.flat()).toHaveLength(new Date(y, 1, 29).getMonth() === 1 ? 366 : 365);
      expect(wall.flat().filter((d) => d.best)).toHaveLength([...days].filter((d) => d.startsWith(`${y}-`)).length);

      const text = JSON.stringify([insights(list, now), dailyNudge(list, now)]);
      expect(text).not.toMatch(/undefined|NaN/);
      for (const b of badgeProgress(list)) expect(b.current).toBeGreaterThanOrEqual(0);
    }
  });
});
