import { beforeEach, describe, expect, it, vi } from 'vitest';

// Telefon modülleri yerine bellek içi sahteleri (web yolu: kayıtlar AsyncStorage'da)
const mem = new Map<string, string>();
let failKey: string | null = null;
vi.mock('react-native', () => ({ Platform: { OS: 'web' }, Appearance: { setColorScheme: () => {}, getColorScheme: () => 'light' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      if (k === failKey) throw new Error('busy');
      return mem.get(k) ?? null;
    },
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
    getAllKeys: async () => [...mem.keys()],
    multiRemove: async (ks: string[]) => ks.forEach((k) => mem.delete(k)),
  },
}));
vi.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));
vi.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));

const { applyRemoteEntries, deleteEntry, rateEntry, updateEntry, importBackup, loadEntries, saveEntry, consumeRecoveryNotice, deleteAllData, loadMetrics, loadSettings, updateSettings, knownPlaces, subscribeEntries } = await import('./storage');
const { scoreCup } = await import('./scoring');
type CupEntry = import('./types').CupEntry;

const cup = (id: string, iso: string, place: string | null, history: CupEntry[] = []): CupEntry => {
  const input = { method: 'espresso' as const, placeName: place, venueKind: place ? ('independent' as const) : ('home' as const), notes: [], origin: null };
  const r = scoreCup(input, history, iso);
  return { id, createdAt: iso, photoUri: null, ...input, score: r.total, parts: r.parts, palateTypeId: 'pure_intensity' };
};

beforeEach(async () => {
  // Her test boş telefonla ve boş bellek listesiyle başlar
  await deleteAllData();
  mem.clear();
});

describe('veri katmanı', () => {
  it('fincan dosyası okunamazsa eşitleme okuması hata verir (boş liste hesaptakileri sildirmesin)', async () => {
    mem.set('cupped.entries.v1', '{bozuk');
    mem.set('cupped.entries.v1.bak', '[{bozuk');
    // Uygulama yeni açılmış gibi (bellekte liste yok)
    vi.resetModules();
    const fresh = await import('./storage');
    expect(await fresh.loadEntries()).toEqual([]); // ekran: boş görünür, hiçbir şey silinmez
    await expect(fresh.loadEntriesForSync()).rejects.toThrow();
  });
  it('ana veri ve yedek bozuksa: kayıt yine yapılır, kullanıcıya bir kez haber verilir', async () => {
    mem.set('cupped.entries.v1', '{bozuk');
    mem.set('cupped.entries.v1.bak', '[{bozuk');
    await saveEntry(cup('a', '2026-11-22T09:00:00.000Z', null));
    expect((await loadEntries()).map((e) => e.id)).toEqual(['a']);
    expect(await consumeRecoveryNotice()).toBe(true);
    expect(await consumeRecoveryNotice()).toBe(false);
    // bozuk ham veri silinmedi, ayrıca saklandı
    const kept = [...mem].filter(([k]) => k.includes('corrupt')).map(([, v]) => v);
    expect(kept).toEqual(expect.arrayContaining(['{bozuk', '[{bozuk']));
  });

  it('geçmişe ("dün") eklenen fincan sonrakinin ilk ziyaret puanını alır; toplam çift sayılmaz', async () => {
    const today = cup('today', '2026-11-22T09:00:00.000Z', 'Kafe X');
    await saveEntry(today);
    const yesterday = cup('yest', '2026-11-21T09:00:00.000Z', 'Kafe X');
    await saveEntry(yesterday);
    const all = await loadEntries();
    expect(all.find((e) => e.id === 'yest')!.parts.discovery).toBe(25);
    expect(all.find((e) => e.id === 'today')!.parts.discovery).toBe(0);
  });

  it('yedekten geri yükleme sonrası yeniden puanlanır', async () => {
    await saveEntry(cup('local', '2026-11-20T09:00:00.000Z', 'Kafe X'));
    const backup = { app: 'Cupped', format: 1, entries: [cup('old', '2026-11-10T09:00:00.000Z', 'Kafe X')] };
    expect(await importBackup(JSON.stringify(backup))).toBe(1);
    const all = await loadEntries();
    expect(all.find((e) => e.id === 'old')!.parts.discovery).toBe(25);
    expect(all.find((e) => e.id === 'local')!.parts.discovery).toBe(0);
  });

  it('eski fincanlı yedek yeni kurulumda denemeyi bitirmez: deneme başlangıcı yedekteki an ya da şimdi', async () => {
    const backup = { app: 'Cupped', format: 1, entries: [cup('old', '2025-01-10T09:00:00.000Z', null)] };
    const before = Date.now();
    await importBackup(JSON.stringify(backup));
    expect(Date.parse((await loadMetrics()).trialStartedAt!)).toBeGreaterThanOrEqual(before);
    await deleteAllData();
    const withStart = { ...backup, metrics: { trialStartedAt: '2026-11-01T00:00:00.000Z' } };
    await importBackup(JSON.stringify(withStart));
    expect((await loadMetrics()).trialStartedAt).toBe('2026-11-01T00:00:00.000Z');
  });

  it('ölçümler okunamazsa içe aktarma hiç başlamaz (fincan eklenmez, ölçümler ezilmez)', async () => {
    mem.set('cupped.metrics.v1', JSON.stringify({ trialStartedAt: '2026-11-01T00:00:00.000Z' }));
    const backup = { app: 'Cupped', format: 1, entries: [cup('old', '2026-11-10T09:00:00.000Z', null)] };
    failKey = 'cupped.metrics.v1';
    try {
      await expect(importBackup(JSON.stringify(backup))).rejects.toThrow();
    } finally {
      failKey = null;
    }
    expect((await loadEntries()).find((e) => e.id === 'old')).toBeUndefined();
    expect(JSON.parse(mem.get('cupped.metrics.v1')!).trialStartedAt).toBe('2026-11-01T00:00:00.000Z');
    expect(await importBackup(JSON.stringify(backup))).toBe(1);
  });

  it('format metin ya da daha yeni sürümse yedek reddedilir', async () => {
    const e = [cup('old', '2026-11-10T09:00:00.000Z', null)];
    await expect(importBackup(JSON.stringify({ app: 'Cupped', format: '2', entries: e }))).rejects.toThrow();
    await expect(importBackup(JSON.stringify({ app: 'Cupped', format: 2, entries: e }))).rejects.toThrow();
    expect(await importBackup(JSON.stringify({ app: 'Cupped', entries: e }))).toBe(1);
  });

  it('her yazmada yedek, bir önceki ana kaydın aynısıdır (dosya ikinci kez okunmadan)', async () => {
    await saveEntry(cup('a', '2026-11-01T09:00:00.000Z', null));
    const afterA = mem.get('cupped.entries.v1');
    await saveEntry(cup('b', '2026-11-02T09:00:00.000Z', null));
    expect(mem.get('cupped.entries.v1.bak')).toBe(afterA);
    const afterB = mem.get('cupped.entries.v1');
    await deleteAllData();
    await saveEntry(cup('c', '2026-11-03T09:00:00.000Z', null));
    expect(mem.get('cupped.entries.v1.bak')).not.toBe(afterB);
  });

  it('yedekteki ayarlar ve hatırlatma seçimi yalnız burada seçilmemişse alınır', async () => {
    const def = await loadSettings();
    const other = { ...def, reminderHour: def.reminderHour + 1 };
    const backup = JSON.stringify({ app: 'Cupped', format: 1, entries: [], settings: other, metrics: { reminderEnabled: true } });
    await importBackup(backup);
    expect((await loadSettings()).reminderHour).toBe(other.reminderHour);
    expect((await loadMetrics()).reminderEnabled).toBe(true);
    await updateSettings({ reminderHour: def.reminderHour + 2 });
    await importBackup(backup);
    expect((await loadSettings()).reminderHour).toBe(def.reminderHour + 2);
  });

  it('aynı kimlikle yeniden kaydedilen fincan ikilenmez ve "silindi" listesinden çıkar', async () => {
    const a = cup('a', '2026-11-01T09:00:00.000Z', null);
    await saveEntry(a);
    await deleteEntry('a');
    expect(mem.get('cupped.deleted.v1')).toContain('"a"');
    await saveEntry(a);
    await saveEntry(a);
    expect(mem.get('cupped.deleted.v1')).toBe('[]');
    expect(JSON.parse(mem.get('cupped.entries.v1')!)).toHaveLength(1);
  });

  it('her yazmada ekranlara güncel liste (en yeni önce) bildirilir; ayrılan dinleyici çağrılmaz', async () => {
    const got: string[][] = [];
    const off = subscribeEntries((l) => got.push(l.map((e) => e.id)));
    await saveEntry(cup('yeni', '2026-11-02T09:00:00.000Z', null));
    await saveEntry(cup('eski', '2026-11-01T09:00:00.000Z', null));
    off();
    await deleteEntry('eski');
    expect(got).toEqual([['yeni'], ['yeni', 'eski']]);
  });

  it('mekan önerileri: en sık gidilen önce, yazım farkları tek, son yazım gösterilir', () => {
    const at = '2026-11-01T09:00:00.000Z';
    const list = ['Az', 'Çok ', 'çok', 'ÇOK'].map((p, i) => cup(`p${i}`, at, p));
    expect(knownPlaces([...list, cup('ev', at, null)])).toEqual(['Çok', 'Az']);
  });

  it('bilinmeyen (daha yeni sürüm) alanlar kayıtta korunur', async () => {
    mem.set('cupped.entries.v1', JSON.stringify([{ ...cup('x', '2026-11-01T09:00:00.000Z', null), futureField: 'kalsın' }]));
    await saveEntry(cup('y', '2026-11-02T09:00:00.000Z', null));
    const raw = JSON.parse(mem.get('cupped.entries.v1')!);
    expect(raw.find((e: { id: string }) => e.id === 'x').futureField).toBe('kalsın');
  });
});

describe('hesaptan gelen değişiklikler', () => {
  it('eşitleme sürerken burada düzenlenen ya da silinen fincan ezilmez, dokunulmayan güncellenir', async () => {
    const at = '2026-11-20T09:00:00.000Z';
    for (const id of ['a', 'b', 'c', 'd']) await saveEntry(cup(id, at, null));
    const seen = await loadEntries();
    // Karardan sonra: a düzenlendi, b silindi, d düzenlendi
    await updateEntry({ ...seen.find((e) => e.id === 'a')!, note: 'yeni not' });
    await deleteEntry('b');
    await updateEntry({ ...seen.find((e) => e.id === 'd')!, note: 'kalsın' });
    // Sayfadan verilen yıldız yalnız yıldızı değiştirir
    const rated = await rateEntry('d', 4);
    expect(rated).toMatchObject({ id: 'd', note: 'kalsın', rating: 4 });
    expect((await loadEntries()).find((e) => e.id === 'd')).toEqual(rated);
    await rateEntry('d', null);
    await expect(rateEntry('yok', 3)).rejects.toThrow();
    const down = ['a', 'b', 'c', 'yeni'].map((id) => ({ ...cup(id, at, null), note: 'hesaptan' }));
    await applyRemoteEntries(down, ['d'], seen);
    const notes = Object.fromEntries((await loadEntries()).map((e) => [e.id, e.note]));
    expect(notes).toEqual({ a: 'yeni not', c: 'hesaptan', d: 'kalsın', yeni: 'hesaptan' });
  });
});

describe('bir kerelik damak tipi taşıma', () => {
  it('eski fincanların tipini kararlı hesapla yeniler ve bir kez çalışır', async () => {
    const { migratePalateTypes } = await import('./storage');
    const old = [cup('a', '2026-11-01T09:00:00.000Z', null), cup('b', '2026-11-02T09:00:00.000Z', null)].map((e) => ({ ...e, palateTypeId: 'yanlis' }));
    mem.set('cupped.entries.v1', JSON.stringify(old));
    await migratePalateTypes();
    const after = JSON.parse(mem.get('cupped.entries.v1')!);
    expect(after.every((e: { palateTypeId: string }) => e.palateTypeId !== 'yanlis')).toBe(true);
    expect(mem.get('cupped.migrated.palateStable')).toBe('1');
    mem.set('cupped.entries.v1', JSON.stringify(old));
    await migratePalateTypes(); // ikinci kez dokunmaz
    expect(JSON.parse(mem.get('cupped.entries.v1')!)[0].palateTypeId).toBe('yanlis');
  });
});
