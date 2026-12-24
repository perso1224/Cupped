import { describe, expect, it, vi } from 'vitest';
import { cupInput, movedToDay } from './cupSave';
import { computePalateTypeId } from './palate';
import { rescoreAfter } from './rescore';
import { scoreCup } from './scoring';
import { METHODS, NOTES, type CupEntry } from './types';

// Rastgele ekleme (bugün/geçmiş), düzenleme, silme ve yedekten geri yükleme: kayıtlar her zaman tutarlı kalmalı.
const mem = new Map<string, string>();
vi.mock('react-native', () => ({ Platform: { OS: 'web' }, Appearance: { setColorScheme: () => {}, getColorScheme: () => 'light' } }));
vi.mock('./reminders', () => ({ refreshReminder: () => {} }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
    getAllKeys: async () => [...mem.keys()],
    multiRemove: async (ks: string[]) => ks.forEach((k) => mem.delete(k)),
  },
}));
vi.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));
vi.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));
const s = await import('./storage');

function rng(seed: number) {
  let x = seed;
  return (n: number) => {
    x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff;
    return (x >>> 8) % n;
  };
}
const PLACES = ['Kafe X', 'kafe x', 'Starbucks', 'Starbucks Moda', 'Kronotrop', 'MOC', 'İnci', 'inci'];
const NOW = Date.UTC(2026, 11, 24, 12);

function pick(r: (n: number) => number) {
  const w = r(4);
  const n = r(3);
  return cupInput({
    method: METHODS[r(METHODS.length)],
    where: w === 0 ? { kind: 'home' } : w === 1 ? { kind: 'office' } : { kind: 'place', name: PLACES[r(PLACES.length)] },
    notes: [...new Set(Array.from({ length: n }, () => NOTES[r(NOTES.length)]))],
    origin: r(3) ? '' : 'Etiyopya',
  });
}
/** cupSave.createCup / editCup ile aynı hesap (kimlik ve saat rastgele değil). */
function build(id: string, createdAt: string, input: ReturnType<typeof pick>, all: CupEntry[]): CupEntry {
  const before = all.filter((e) => e.id !== id && e.createdAt < createdAt);
  const { total, parts } = scoreCup(input, before, createdAt);
  return { id, createdAt, photoUri: null, ...input, brew: null, note: null, rating: null, captureMs: null, photoCheck: 'skipped', score: total, parts, palateTypeId: computePalateTypeId([...before, { ...input, createdAt }]) };
}

describe('rastgele işlemlerden sonra kayıtlar', () => {
  it('puan ve damak tipi baştan hesaplananla aynı; yedek → boş telefon aynı listeyi verir', async () => {
    for (let seed = 1; seed <= 60; seed++) {
      const r = rng(seed);
      await s.deleteAllData();
      mem.clear();
      let backup: CupEntry[] = [];
      for (let i = 0; i < 40; i++) {
        const all = await s.loadEntries();
        const op = r(10);
        if (op < 5 || !all.length) {
          const at = new Date(NOW - r(20) * 86400000 - r(86400) * 1000 - i).toISOString();
          await s.saveEntry(build(`c${i}`, at, pick(r), all));
        } else if (op < 7) {
          const o = all[r(all.length)];
          const at = r(2) ? o.createdAt : movedToDay(o.createdAt, 'yesterday', new Date(NOW));
          if (all.some((e) => e.id !== o.id && e.createdAt === at)) continue;
          await s.updateEntry(build(o.id, at, pick(r), all));
        } else if (op === 7) await s.deleteEntry(all[r(all.length)].id);
        else if (op === 8) backup = all;
        else await s.importBackup(JSON.stringify({ app: 'Cupped', format: 1, entries: backup }));

        const list = await s.loadEntries();
        const full = rescoreAfter(list, '');
        expect({ seed, i, op, list }).toEqual({ seed, i, op, list: full });
        expect(list.map((e) => e.createdAt)).toEqual(list.map((e) => e.createdAt).sort().reverse());
        expect(new Set(list.map((e) => e.id)).size).toBe(list.length);
      }
      const last = await s.loadEntries();
      expect(JSON.parse(mem.get('cupped.entries.v1')!)).toHaveLength(last.length); // bellek = telefon
      await s.deleteAllData();
      await s.importBackup(JSON.stringify({ app: 'Cupped', format: 1, entries: last }));
      expect(await s.loadEntries()).toEqual(last);
    }
  });

  it('bozuk ya da saçma telefon hafızası uygulamayı çökertmez, bozuk veri silinmez', async () => {
    const junk = ['', 'null', '0', '"x"', '[]', '{}', '[null,1,"a",{}]', '{"a":', '[{"id":"a","createdAt":"x"}]', '[{"id":"a","createdAt":"2026-01-01","method":"filter","notes":"x","brew":7,"parts":[],"score":"NaN","rating":99}]', '{"reminderHour":99,"reminderMinute":-4,"caffeineRef":"x","activeDays":7,"newSaved":"a","sharesCompleted":3,"celebratedBadges":"x","favMethod":"zzz","nickname":5}'];
    for (const j of junk) {
      for (const key of ['cupped.entries.v1', 'cupped.profile.v1', 'cupped.metrics.v1', 'cupped.settings.v1', 'cupped.counters.v1']) mem.set(key, j);
      vi.resetModules();
      const f = await import('./storage');
      const entries = await f.loadEntries();
      expect(Array.isArray(entries)).toBe(true);
      await f.loadProfile();
      const m = await f.loadMetrics();
      const st = await f.loadSettings();
      expect(st.reminderHour).toBeGreaterThanOrEqual(0);
      expect(st.reminderHour).toBeLessThan(24);
      expect(st.reminderMinute).toBeGreaterThanOrEqual(0);
      expect(Array.isArray(m.activeDays)).toBe(true);
      await f.recordActiveDay();
      await f.saveEntry(build('yeni', new Date(NOW).toISOString(), pick(rng(3)), entries));
      expect((await f.loadEntries()).some((e) => e.id === 'yeni')).toBe(true);
    }
  });
});
