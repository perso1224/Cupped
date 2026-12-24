import { beforeEach, describe, expect, it, vi } from 'vitest';
const mem = new Map<string, string>();
const files = new Map<string, string>();
let failKey: string | null = null;
vi.mock('react-native', () => ({ Platform: { OS: 'web' }, Appearance: { setColorScheme: () => {}, getColorScheme: () => 'light' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => { if (k === failKey) throw new Error('full'); mem.set(k, v); },
  removeItem: async (k: string) => void mem.delete(k), getAllKeys: async () => [...mem.keys()],
  multiRemove: async (ks: string[]) => ks.forEach((k) => mem.delete(k)) } }));
vi.mock('expo-file-system', () => { class File { p: string; constructor(...a: string[]) { this.p = a.join('/'); } get uri() { return this.p; } get name() { return this.p.split('/').pop()!; } get exists() { return files.has(this.p); } create() { files.set(this.p, ''); } write(s: string) { files.set(this.p, s); } delete() { files.delete(this.p); } }
  return { File, Directory: class { exists = false; }, Paths: { document: 'doc', cache: { toString: () => 'cache', list: () => [...files.keys()].filter((k) => k.startsWith('cache')).map((k) => new File(k)) } } }; });
vi.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));
const S = await import('./storage');
const { scoreCup } = await import('./scoring');
type E = import('./types').CupEntry;
beforeEach(async () => { failKey = null; await S.deleteAllData(); mem.clear(); files.clear(); });
let seed = 1; const R = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
async function fill(n: number, extra: Partial<E> = {}) {
  let t = Date.UTC(2026, 7, 1, 6);
  for (let i = 0; i < n; i++) {
    t += (R(40) + 1) * 3600e3;
    const iso = new Date(t).toISOString(); const kind = (['home', 'independent', 'chain', 'office'] as const)[R(4)];
    const input = { method: (['espresso', 'filter', 'milk', 'turkish', 'coldbrew'] as const)[R(5)], placeName: kind === 'independent' ? `K${R(9)}` : kind === 'chain' ? ['Starbucks', 'Mado'][R(2)] : null, venueKind: kind, notes: R(2) ? (['fruity', 'bold'] as const).slice() : [], origin: R(3) ? null : 'Kenya' };
    const r = scoreCup(input as never, await S.loadEntries(), iso);
    await S.saveEntry({ id: `c${i}`, createdAt: iso, utcOffset: 180, photoUri: R(2) ? `cups/c${i}.jpg` : null, ...input, brew: { doseG: 18, waterMl: 36, grind: null }, note: 'ş "x"\n☕', rating: 4, score: r.total, parts: r.parts, palateTypeId: 'pure_intensity', ...extra } as E);
  }
}
const noPhoto = (l: E[]) => l.map((e) => ({ ...e, photoUri: null }));
const exp = async () => files.get(await S.exportAllData())!;
const base = (id: string) => ({ id, createdAt: '2026-11-01T08:00:00.000Z', photoUri: null, method: 'espresso', placeName: null, venueKind: 'home', notes: [], origin: null, score: 75, parts: { base: 40, effort: 25, depth: 0, discovery: 10, selectivity: 0 }, palateTypeId: 'pure_intensity' }) as unknown as E;
describe('yedek dosyası (uçtan uca)', () => {
  for (const tz of ['Europe/Istanbul', 'America/New_York', 'Asia/Tokyo'])
    it(`yeni telefon, birebir (${tz})`, async () => {
      process.env.TZ = 'Europe/Istanbul';
      for (const s0 of [1, 2, 3, 4, 5, 6]) {
        seed = s0;
        await fill(60); await S.migratePalateTypes(); const before = await S.loadEntries(); const json = await exp();
        await S.deleteAllData(); process.env.TZ = tz;
        expect(await S.importBackup(json)).toBe(60);
        const after = await S.loadEntries();
        expect(after).toEqual(noPhoto(before)); // puanlar başka dilimde de aynı
        expect(await S.importBackup(json)).toBe(0);
        expect(await S.loadEntries()).toEqual(after);
        await S.deleteAllData(); process.env.TZ = 'Europe/Istanbul';
      }
    });
  it('aynı telefonda 10 fincan silinip geri: puanlar eski haline', async () => {
    seed = 9; await fill(50); await S.migratePalateTypes(); const before = await S.loadEntries(); const json = await exp();
    for (let i = 0; i < 10; i++) await S.deleteEntry(`c${i * 4}`);
    expect(await S.importBackup(json)).toBe(10);
    const del = new Set(Array.from({ length: 10 }, (_, i) => `c${i * 4}`));
    expect(await S.loadEntries()).toEqual(before.map((e) => (del.has(e.id) ? { ...e, photoUri: null } : e)));
  });
  it('bozuk/yarım/boş/başka dosya: hata, veri aynı', async () => {
    await fill(5); const before = await S.loadEntries(); const json = await exp();
    for (const bad of ['', ' ', json.slice(0, -40), json.slice(0, 300), '[]', 'null', '1', '{}', '{"entries":[]}', '{"app":"Other","entries":[]}', '%PDF-1', JSON.stringify({ app: 'Cupped', entries: {} }), JSON.stringify({ app: 'Cupped', entries: Array(20001).fill({}) })]) await expect(S.importBackup(bad)).rejects.toThrow(S.InvalidBackupError);
    expect(await S.loadEntries()).toEqual(before);
  });
  it('başında BOM olan dosya okunur', async () => { await fill(2); const j = await exp(); await S.deleteAllData(); expect(await S.importBackup('\uFEFF' + j)).toBe(2); });
  it('sadece okunamayan kayıtlar: "hepsi zaten telefonunda" denmez, hata verir', async () => {
    await expect(S.importBackup(JSON.stringify({ app: 'Cupped', format: 1, entries: [{ id: 'a', createdAt: 'x' }, { id: 'b', createdAt: '2026-11-01T08:00:00.000Z', method: 'aeropress' }] }))).rejects.toThrow();
  });
  it('yazma hatası: tekrar denenince tamam', async () => {
    await fill(8); const j = await exp(); await S.deleteAllData();
    failKey = 'cupped.entries.v1'; await expect(S.importBackup(j)).rejects.toThrow(); failKey = null;
    expect(await S.importBackup(j)).toBe(8); expect((await S.loadEntries()).length).toBe(8);
  });
  it('bu sürümün okuyamadığı kayıt dosyaya girer', async () => {
    await fill(1); const raw = JSON.parse(mem.get('cupped.entries.v1')!); raw.push({ id: 'future', createdAt: '2026-11-01T08:00:00.000Z', method: 'aeropress' }); mem.set('cupped.entries.v1', JSON.stringify(raw));
    expect(JSON.parse(await exp()).entries.map((e: E) => e.id)).toContain('future');
  });
  it('kayıtlar bozulunca yedekten dönüş: telefonda duran fotoğraf fincana bağlı kalır', async () => {
    await S.saveEntry({ ...base('p'), photoUri: 'cups/p.jpg' }); const j = await exp();
    files.set('doc/cups/p.jpg', 'x'); mem.set('cupped.entries.v1', '{bozuk'); mem.set('cupped.entries.v1.bak', '{bozuk');
    expect(await S.importBackup(j)).toBe(1); expect((await S.loadEntries())[0].photoUri).toBe('cups/p.jpg');
    await S.deleteEntry('p'); expect(files.has('doc/cups/p.jpg')).toBe(false);
    await S.importBackup(j); expect((await S.loadEntries())[0].photoUri).toBe(null);
  });
});
