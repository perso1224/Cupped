import { describe, expect, it, vi } from 'vitest';
import type { CupEntry } from './types';

// Fincan yazılırken uygulama HER dosya adımında bir kez öldürülür (yarım yazma dahil), sonra yeniden açılır:
// liste ya işlemden önceki ya da sonraki hali olmalı; asla boş, bozuk ya da eksik olmamalı. Sonraki kayıt da çalışmalı.
const files = new Map<string, string>();
const kv = new Map<string, string>();
let steps = 0;
let dieAt = Infinity;
class Killed extends Error {}
/** Bir dosya adımı: ölüm anında adım yarım kalır, sonrasında hiçbir adım çalışmaz (uygulama kapandı). */
function step(run: () => void, half: () => void = () => {}) {
  steps++;
  if (steps === dieAt) half();
  if (steps >= dieAt) throw new Killed();
  run();
}

vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, Appearance: { setColorScheme: () => {}, getColorScheme: () => 'light' } }));
vi.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => kv.get(k) ?? null,
    setItem: async (k: string, v: string) => step(() => void kv.set(k, v)),
    removeItem: async (k: string) => step(() => void kv.delete(k)),
    getAllKeys: async () => [...kv.keys()],
    multiRemove: async (ks: string[]) => step(() => ks.forEach((k) => kv.delete(k))),
  },
}));
vi.mock('expo-file-system', () => {
  const join = (...p: unknown[]) => p.map((x) => (typeof x === 'string' ? x : (x as { uri: string }).uri)).join('/');
  class File {
    uri: string;
    constructor(...p: unknown[]) {
      this.uri = join(...p);
    }
    get name() {
      return this.uri.split('/').pop()!;
    }
    get exists() {
      return files.has(this.uri);
    }
    create() {
      step(() => void files.set(this.uri, ''));
    }
    writeSync(t: string) {
      step(() => void files.set(this.uri, t), () => void files.set(this.uri, t.slice(0, t.length >> 1)));
    }
    moveSync(dest: File) {
      // Yarım kalan taşıma: hedef silinmiş ama kaynak henüz taşınmamış (en kötü hal)
      step(() => {
        files.set(dest.uri, files.get(this.uri)!);
        files.delete(this.uri);
        this.uri = dest.uri;
      }, () => void files.delete(dest.uri));
    }
    async text() {
      return files.get(this.uri)!;
    }
    textSync() {
      return files.get(this.uri)!;
    }
    delete() {
      step(() => void files.delete(this.uri));
    }
  }
  class Directory {
    uri: string;
    constructor(...p: unknown[]) {
      this.uri = join(...p);
    }
    exists = true;
    create() {}
    delete() {}
    list() {
      return [...files.keys()].filter((k) => k.startsWith(this.uri + '/')).map((k) => new File(k));
    }
  }
  return { File, Directory, Paths: { document: 'doc', cache: new Directory('cache') } };
});

const cup = (i: number): CupEntry => ({
  id: `c${i}`, createdAt: new Date(Date.UTC(2026, 11, 1, i)).toISOString(), photoUri: null, method: 'filter', placeName: null, venueKind: 'home', notes: [], origin: null,
  score: 50, parts: { base: 40, effort: 10, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'classic_master',
});
const restart = async () => {
  steps = 0;
  dieAt = Infinity;
  vi.resetModules();
  return import('./storage');
};

const ACTIONS: Record<string, { run: (s: typeof import('./storage')) => Promise<unknown>; after: string }> = {
  ekleme: { run: (s) => s.saveEntry(cup(4)), after: 'c4,c3,c2,c1' },
  düzenleme: { run: (s) => s.updateEntry({ ...cup(2), rating: 5 }), after: 'c3,c2*,c1' },
  silme: { run: (s) => s.deleteEntry('c2'), after: 'c3,c1' },
  'yedekten yükleme': { run: (s) => s.importBackup(JSON.stringify({ app: 'Cupped', format: 1, entries: [cup(9)] })), after: 'c9,c3,c2,c1' },
};
const show = (l: CupEntry[]) => l.map((e) => e.id + (e.rating ? '*' : '')).join();

describe('yazarken kapanan uygulama', () => {
  for (const [name, a] of Object.entries(ACTIONS))
    for (const start of ['dosya', 'eski sürüm (AsyncStorage)'])
      it(`${name}, ${start}: her adımda eski ya da yeni hal`, async () => {
        const seen = new Set<string>();
        for (let n = 1; ; n++) {
          files.clear();
          kv.clear();
          let s = await restart();
          if (start === 'dosya') for (const i of [1, 2, 3]) await s.saveEntry(cup(i));
          else kv.set('cupped.entries.v1', JSON.stringify([cup(3), cup(2), cup(1)]));
          s = await restart();
          dieAt = n;
          const finished = await a.run(s).then(() => steps < n, () => false);
          s = await restart();
          const now = show(await s.loadEntries());
          seen.add(now);
          expect({ n, now, ok: ['c3,c2,c1', a.after].includes(now) }).toEqual({ n, now, ok: true });
          // Açılıştan sonraki ilk kayıt da listeyi bozmaz
          await s.saveEntry(cup(20));
          s = await restart();
          expect({ n, l: show(await s.loadEntries()) }).toEqual({ n, l: `c20,${now}` });
          if (finished) break;
          expect(n).toBeLessThan(60);
        }
        expect(seen).toEqual(new Set(['c3,c2,c1', a.after])); // iki hal de gerçekten görüldü
      });
});
