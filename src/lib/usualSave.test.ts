import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Gerçek depolama + createCup; yalnız telefon modülleri sahte (storage.test.ts gibi)
const mem = new Map<string, string>();
let failWrites = false;
vi.mock('react-native', () => ({ Platform: { OS: 'web' }, Appearance: { setColorScheme: () => {}, getColorScheme: () => 'light' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      if (failWrites) throw new Error('disk');
      mem.set(k, v);
    },
    removeItem: async (k: string) => void mem.delete(k),
    getAllKeys: async () => [...mem.keys()],
    multiRemove: async (ks: string[]) => ks.forEach((k) => mem.delete(k)),
  },
}));
vi.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));
vi.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));
const refresh = vi.fn(async () => {});
vi.mock('./reminders', () => ({ refreshReminder: () => refresh() }));

const s = await import('./storage');
const { createCup, editCup } = await import('./cupSave');
const { canUndo, saveUsual, undoUsual } = await import('./usualSave');
const { lastSugar } = await import('./turkish');
const { earnedBadges } = await import('./progress');

const form = { method: 'filter' as const, where: { kind: 'home' as const }, notes: ['fruity' as const], origin: 'Kenya', dose: '18', water: '250', grind: null, note: 'özel', rating: 5, when: 'now' as const, photo: null, photoWidth: undefined, photoCheck: null, openedAt: 0 };
async function seed(days: number) {
  vi.useFakeTimers({ toFake: ['Date'] });
  for (let i = days; i > 0; i--) {
    vi.setSystemTime(new Date(2026, 5, 19 - i, 8, 15));
    await createCup(form);
  }
  vi.setSystemTime(new Date(2026, 5, 19, 8, 30));
  await s.updateMetrics(() => {}); // sayaç kuyruğu boşalsın
}
const usual = { method: 'filter' as const, where: { kind: 'home' as const } };

beforeEach(async () => {
  failWrites = false;
  await s.deleteAllData();
  mem.clear();
});
afterEach(() => vi.useRealTimers());

describe('her zamanki: kayıt ve geri alma', () => {
  it('normal fincan gibi puanlanır; önceki fincanın yıldızı, notları, menşei ve tarifi kopyalanmaz', async () => {
    await seed(9);
    const r = (await saveUsual(usual))!;
    const e = (await s.getEntry(r.result.id))!;
    expect(e).toMatchObject({ method: 'filter', venueKind: 'home', photoUri: null, photoCheck: 'skipped', rating: null, note: null, notes: [], origin: null, brew: null });
    expect(e.createdAt).toBe(new Date(2026, 5, 19, 8, 30).toISOString());
    const byForm = await createCup({ ...form, notes: [], origin: '', dose: '', water: '', note: '', rating: null });
    expect(byForm.ok && (await s.getEntry(byForm.id))!.score).toBe(e.score);
  });

  it('Türk kahvesinde satırdaki şeker kaydedilir, form sonraki sefer onu hatırlar', async () => {
    await seed(3);
    const r = (await saveUsual({ method: 'turkish', where: { kind: 'home' } }, 'medium'))!;
    expect((await s.getEntry(r.result.id))!.sugar).toBe('medium');
    expect(lastSugar(await s.loadEntries())).toBe('medium');
  });

  // 1..30 gün: rozet kazandıran ve damak tipini evrimleştiren günler de bunların içinde
  it('geri alınca fincanlar ve ölçümler birebir eski haline döner', async () => {
    let badges = 0;
    for (const days of [1, 2, 6, 9, 13, 29]) {
      await s.deleteAllData();
      await seed(days);
      const entries = mem.get('cupped.entries.v1');
      const metrics = mem.get('cupped.metrics.v1');
      const earned = earnedBadges(await s.loadEntries()).length;
      const r = (await saveUsual(days === 9 ? { method: 'espresso', where: { kind: 'place', name: 'Moc' } } : usual))!;
      if (r.result.badges) badges++;
      expect(mem.get('cupped.metrics.v1')).not.toBe(metrics);
      expect(await undoUsual(r)).toBe(true);
      await s.updateMetrics(() => {});
      expect(JSON.parse(mem.get('cupped.entries.v1')!)).toEqual(JSON.parse(entries!)); // alan sırası önemsiz
      expect(mem.get('cupped.metrics.v1')).toBe(metrics);
      expect(earnedBadges(await s.loadEntries()).length).toBe(earned);
    }
    expect(badges).toBeGreaterThan(0);
  });

  it('damak evrimi zamanı ve deneme başlangıcı da geri döner; arada değişen ölçüm korunur', async () => {
    await seed(9);
    await s.updateMetrics((m) => {
      m.trialStartedAt = null;
      m.lastEvolutionAt = null;
    });
    const r = (await saveUsual(usual))!;
    expect(r.after.trialStartedAt).not.toBeNull();
    // evrim olmuş gibi
    await s.updateMetrics((m) => {
      m.lastEvolutionAt = '2026-06-19T05:30:00.000Z';
      m.clubViews = 4;
    });
    await undoUsual({ ...r, after: { ...r.after, lastEvolutionAt: '2026-06-19T05:30:00.000Z' } });
    expect(await s.loadMetrics()).toMatchObject({ trialStartedAt: null, lastEvolutionAt: null, clubViews: 4 });
  });

  it('kayıt yazılamazsa null; geri alma yazılamazsa false ve sayaçlar değişmez', async () => {
    await seed(9);
    failWrites = true;
    expect(await saveUsual(usual)).toBeNull();
    failWrites = false;
    const r = (await saveUsual(usual))!;
    const metrics = mem.get('cupped.metrics.v1');
    failWrites = true;
    expect(await undoUsual(r)).toBe(false);
    failWrites = false;
    expect(mem.get('cupped.metrics.v1')).toBe(metrics);
    expect(await s.getEntry(r.result.id)).toBeTruthy();
  });

  // Aynı rastgele geçmiş iki kez oynatılır: biri "Her zamanki" + geri al ile, biri hiç olmamış gibi
  it('rastgele işlemlerle: geri alma öneriliyorsa sonuç, kayıt hiç olmamış geçmişle aynıdır', async () => {
    const rng = (seed: number) => () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
    const clean = async () => ({
      entries: (await s.loadEntries()).map(({ id: _id, ...e }) => e),
      metrics: await s.loadMetrics(),
    });
    let undone = 0;
    let refused = 0;
    const play = async (seed: number, withUsual: boolean) => {
      await s.deleteAllData();
      const r = rng(seed * 7919);
      const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
      const cup = () => ({ ...form, method: pick(['filter', 'espresso', 'turkish', 'milk'] as const), where: pick([{ kind: 'home' }, { kind: 'office' }, { kind: 'place', name: 'Moc' }, { kind: 'place', name: 'Petra' }] as const), notes: [pick(['fruity', 'nutty', 'chocolate'] as const)], rating: null });
      vi.useFakeTimers({ toFake: ['Date'] });
      const days = 1 + Math.floor(r() * 12);
      const step = async (first: boolean) => {
        const list = await s.loadEntries();
        // İlk sırada "her zamanki" olabilir: iki oynatmada da aynı eski fincan seçilsin
        const old = pick(list.slice(-days));
        const op = r();
        if (op < 0.25) await createCup(cup());
        else if (op < 0.4) await createCup({ ...cup(), when: 'yesterday' });
        else if (op < 0.7) await editCup(old, { ...cup(), when: pick(['now', 'yesterday'] as const), photoChanged: false, dateChanged: r() < 0.5 });
        else if (op < 0.85) await s.rateEntry(old.id, 1 + Math.floor(r() * 5));
        else if (first) await s.updateMetrics((m) => void (m.clubViews += 1));
        await s.updateMetrics(() => {});
        vi.setSystemTime(Date.now() + 60_000 * (1 + Math.floor(r() * 300))); // gece yarısını da geçebilir
      };
      for (let i = days; i > 0; i--) {
        vi.setSystemTime(new Date(2026, 5, 19 - i, 8 + Math.floor(r() * 8), 15));
        await createCup(cup());
      }
      vi.setSystemTime(new Date(2026, 5, 19, 20, 30));
      await s.updateMetrics(() => {});
      const u = { method: pick(['filter', 'turkish', 'coldbrew'] as const), where: pick([{ kind: 'home' }, { kind: 'place', name: 'Yeni Yer' }] as const) };
      const saved = withUsual ? (await saveUsual(u))! : null;
      vi.setSystemTime(Date.now() + 60_000);
      const steps = Math.floor(r() * 3);
      for (let i = 0; i < steps; i++) await step(true);
      if (saved) {
        if (!canUndo(saved, await s.loadEntries())) return null;
        expect(await undoUsual(saved)).toBe(true);
        await s.updateMetrics(() => {});
      }
      await step(true);
      return clean();
    };
    for (let seed = 1; seed <= 150; seed++) {
      const a = await play(seed, true);
      if (!a) {
        refused++;
        continue;
      }
      undone++;
      // JSON: -0 / 0 farkı gibi yalnız bellekte olan ayrıntılar sayılmasın
      expect(JSON.parse(JSON.stringify(a)), `tohum ${seed}`).toEqual(JSON.parse(JSON.stringify(await play(seed, false))));
    }
    expect(undone).toBeGreaterThan(40);
    expect(refused).toBeGreaterThan(20);
  }, 60_000);
});
