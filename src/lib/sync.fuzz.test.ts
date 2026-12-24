import { describe, expect, it, vi } from 'vitest';
import { entryHash } from './syncMerge';
import type { CupEntry } from './types';

// İki telefon, tek hesap. Gerçek sync.ts + storage.ts; telefon hafızası, sunucu ve internet bellek içi sahteler.
// Rastgele ekleme, düzenleme, fotoğraf değiştirme, silme, yedekten geri yükleme, yeniden kurulum, internet kopması
// ve eşitleme sürerken yapılan değişikliklerden sonra hiçbir fincan ya da fotoğraf kaybolmamalı.

type Mods = { s: typeof import('./storage'); y: typeof import('./sync') };
type Phone = { mem: Map<string, string>; files: Set<string>; m: Mods };
type Row = { id: string; data: Partial<CupEntry>; deleted: boolean; updated_at: string; user_id: string };

let cur: Phone;
let clock = 0;
let rows: Row[] = [];
let state: Record<string, unknown> | null = null;
let bucket = new Set<string>();
let failPct = 0;
let rand: (n: number) => number = () => 0;
let during: (() => Promise<void>) | null = null;
const stamp = () => new Date(Date.UTC(2026, 11, 1) + (clock += 1000)).toISOString();
/** İnternet: istek hiç gitmez (1) ya da gider ama yanıtı gelmez (2). */
const net = () => (rand(100) < failPct ? 1 + rand(2) : 0);

vi.mock('react-native', () => ({ Platform: { OS: 'web' }, AppState: { addEventListener: () => {} }, Appearance: { setColorScheme: () => {}, getColorScheme: () => 'light' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => cur.mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void cur.mem.set(k, v),
    removeItem: async (k: string) => void cur.mem.delete(k),
    getAllKeys: async () => [...cur.mem.keys()],
    multiRemove: async (ks: string[]) => ks.forEach((k) => cur.mem.delete(k)),
  },
}));
vi.mock('expo-file-system', () => {
  class File {
    path: string;
    constructor(...parts: string[]) {
      this.path = parts.filter(Boolean).join('/');
    }
    get uri() {
      return this.path;
    }
    get exists() {
      return cur.files.has(this.path);
    }
    size = 10;
    delete() {
      cur.files.delete(this.path);
    }
    async arrayBuffer() {
      return new ArrayBuffer(1);
    }
  }
  class Directory {
    exists = true;
    create() {}
    delete() {
      cur.files.clear();
    }
  }
  return { File, Directory, Paths: { document: '', cache: { list: () => [] } } };
});
vi.mock('expo-image-manipulator', () => ({
  ImageManipulator: {
    manipulate: () => {
      throw new Error('yok');
    },
  },
  SaveFormat: {},
}));
vi.mock('./reminders', () => ({ refreshReminder: async () => {} }));
vi.mock('./remotePhotos', () => ({
  uploadRemotePhoto: async (name: string) => {
    await during?.();
    const f = net();
    if (f !== 1) bucket.add(name);
    if (f) throw new Error('internet');
  },
  downloadRemotePhoto: async (name: string, target: { path: string }) => {
    if (net() || !bucket.has(name)) return false;
    cur.files.add(target.path);
    return true;
  },
  removeRemotePhotos: async (names: string[]) => {
    const f = net();
    if (f !== 1) names.forEach((n) => bucket.delete(n));
    return !f;
  },
  removeAllRemotePhotosR2: async () => true,
}));

class Query {
  private f: ((r: Row) => boolean)[] = [];
  private op = 'select';
  private body: unknown;
  private from = 0;
  private to = Infinity;
  constructor(private table: string) {}
  select() {
    return this;
  }
  order() {
    return this;
  }
  maybeSingle() {
    return this;
  }
  single() {
    return this;
  }
  gt(c: 'updated_at', v: string) {
    this.f.push((r) => r[c] > v);
    return this;
  }
  eq() {
    return this;
  }
  in(c: 'id', v: string[]) {
    this.f.push((r) => v.includes(r[c]));
    return this;
  }
  range(a: number, b: number) {
    this.from = a;
    this.to = b;
    return this;
  }
  upsert(b: unknown) {
    this.op = 'upsert';
    this.body = b;
    return this;
  }
  update(b: unknown) {
    this.op = 'update';
    this.body = b;
    return this;
  }
  async run() {
    const f = net();
    const err = { data: null, error: new Error('internet') };
    if (f === 1) return err;
    if (this.table === 'user_state') {
      if (this.op === 'upsert') state = { ...(this.body as object) };
      return f ? err : { data: state, error: null };
    }
    let data: Row[] = [];
    if (this.op === 'upsert')
      for (const r of JSON.parse(JSON.stringify(this.body)) as Row[]) rows = [...rows.filter((x) => x.id !== r.id), { ...r, updated_at: stamp() }];
    else {
      data = rows.filter((r) => this.f.every((g) => g(r)));
      if (this.op === 'update') for (const r of data) Object.assign(r, JSON.parse(JSON.stringify(this.body)), { updated_at: stamp() });
    }
    return f ? err : { data: JSON.parse(JSON.stringify(data.slice(this.from, this.to + 1))), error: null };
  }
  then<T>(ok: (v: unknown) => T, bad?: (e: unknown) => T) {
    return this.run().then(ok, bad);
  }
}
vi.mock('./supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }), onAuthStateChange: () => {} },
    rpc: async () => (net() ? { data: null, error: new Error('internet') } : { data: stamp(), error: null }),
    from: (t: string) => new Query(t),
  },
}));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

async function newPhone(): Promise<Phone> {
  vi.resetModules();
  const p: Phone = { mem: new Map([['cupped.profile.v1', JSON.stringify({ cupsPerDay: 'few', usualPlace: 'home', favMethod: 'filter', notes: [], goal: 'explore', nickname: 'a', onboardedAt: '2026-10-20T08:00:00.000Z', starterTypeId: 'classic_master' })]]), files: new Set(), m: null as unknown as Mods };
  cur = p;
  p.m = { s: await import('./storage'), y: await import('./sync') };
  return p;
}
function rng(seed: number) {
  let x = seed;
  return (n: number) => {
    x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff;
    return (x >>> 8) % n;
  };
}
const make = (id: string, i: number, photoUri: string | null): CupEntry => ({
  id, createdAt: new Date(Date.UTC(2026, 10, 1) + i * 3600000).toISOString(), photoUri, method: 'filter', placeName: null, venueKind: 'home', notes: [], origin: null, brew: null, note: null, rating: null, captureMs: null, photoCheck: null,
  score: 60, parts: { base: 40, effort: 20, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'pourover_philosopher',
});

async function scenario(seed: number) {
  rand = rng(seed);
  const r = rng(seed * 31 + 7);
  rows = [];
  state = null;
  bucket = new Set();
  failPct = 0;
  const phones = [await newPhone(), await newPhone()];
  const log: string[] = [];
  const deleted = new Set<string>();
  const hadPhoto = new Set<string>();
  let next = 0;
  let backup: CupEntry[] = [];

  const act = async (pi: number) => {
    const p = phones[pi];
    cur = p;
    const { s } = p.m;
    const list = await s.loadEntries();
    const op = r(12);
    const e = list[r(Math.max(1, list.length))];
    if (op < 4 || !e) {
      const id = `c${next++}`;
      const photo = r(3) ? `cups/${id}.jpg` : null;
      if (photo) {
        p.files.add(photo);
        hadPhoto.add(id);
      }
      await s.saveEntry(make(id, next, photo));
      log.push(`${pi}+${id}${photo ? 'F' : ''}`);
    } else if (op < 7) {
      await s.updateEntry({ ...e, rating: 1 + r(5), note: String(r(1000)) });
      log.push(`${pi}~${e.id}`);
    } else if (op === 7) {
      const photo = `cups/${e.id}-v${next++}.jpg`;
      p.files.add(photo);
      hadPhoto.add(e.id);
      await s.updateEntry({ ...e, photoUri: photo });
      log.push(`${pi}F${e.id}`);
    } else if (op === 8) {
      deleted.add(e.id);
      await s.deleteEntry(e.id);
      log.push(`${pi}-${e.id}`);
    } else if (op === 9) {
      backup = list;
      log.push(`${pi}yedek`);
    }
  };
  const sync = async (pi: number) => {
    cur = phones[pi];
    const res = await phones[pi].m.y.syncNow();
    log.push(`${pi}S${res === 'ok' ? '' : '!'}`);
  };

  for (let i = 0; i < 40; i++) {
    clock += r(4) * 200000; // eşitlemeler arası 0-10 dk
    const pi = r(2);
    const k = r(10);
    if (k < 6) await act(pi);
    else if (k < 9) {
      failPct = r(3) ? 0 : 25;
      during = r(4) ? null : async () => { during = null; log.push('['); await act(pi); log.push(']'); };
      await sync(pi);
      during = null;
      failPct = 0;
    } else {
      // Yeniden kurulum: her şey hesaptayken uygulama silinip kurulur, bazen önce eski yedek yüklenir
      // (çıkış yapmak da aynı koşula bağlı: auth.signOut önce syncFresh + hasUnsyncedCups der, sonra telefondakiler silinir)
      cur = phones[pi];
      failPct = r(2) ? 0 : 30;
      during = r(3) ? null : async () => { during = null; log.push('['); await act(pi); log.push(']'); };
      const res = await cur.m.y.syncFresh();
      during = null;
      const waiting = res !== 'ok' || (await cur.m.y.hasUnsyncedCups());
      failPct = 0;
      log.push(`${pi}Ç${waiting ? '!' : ''}`);
      if (waiting) continue;
      phones[pi] = await newPhone();
      log.push(`${pi}KUR`);
      if (r(2)) {
        for (const b of backup) if (!rows.some((x) => x.id === b.id && !x.deleted)) deleted.add(b.id); // eski yedekten geri gelen: serbest
        await cur.m.s.importBackup(JSON.stringify({ app: 'Cupped', format: 1, entries: backup }));
        log.push(`${pi}geri`);
      }
      failPct = r(3) ? 0 : 25;
      await sync(pi);
      failPct = 0;
    }
  }
  for (let i = 0; i < 4; i++) for (const pi of [0, 1]) { clock += 600000; await sync(pi); }

  const view = (l: CupEntry[]) => l.map((e) => `${e.id}:${entryHash(e)}`).sort();
  const live = rows.filter((x) => !x.deleted).map((x) => x.data as CupEntry);
  const problems: string[] = [];
  // Bir telefonda silinen, ötekinde düzenlendiği için geri gelen fincanın fotoğrafı silinmiş olabilir: denetlenmez
  for (const [i, p] of phones.entries()) {
    cur = p;
    const l = await p.m.s.loadEntries();
    if (JSON.stringify(view(l)) !== JSON.stringify(view(live))) problems.push(`telefon ${i} hesaptan farklı`);
    for (const e of l) if (e.photoUri && !deleted.has(e.id) && !p.files.has(e.photoUri)) problems.push(`telefon ${i}: ${e.id} fotoğrafı yok (${e.photoUri})`);
  }
  for (const e of live) {
    if (e.photoUri && !deleted.has(e.id) && !bucket.has(e.photoUri.split('/')[1])) problems.push(`hesapta ${e.id} fotoğrafı yok (${e.photoUri})`);
    if (hadPhoto.has(e.id) && !deleted.has(e.id) && !e.photoUri) problems.push(`${e.id} fotoğrafsız kaldı`);
  }
  for (let i = 0; i < next; i++) if (log.some((x) => x.includes(`+c${i}`) && x.slice(2).replace('F', '') === `c${i}`) && !deleted.has(`c${i}`) && !live.some((e) => e.id === `c${i}`)) problems.push(`c${i} kayboldu`);
  return { problems, log: log.join(' ') };
}

// Daha uzun deneme: FUZZ=1000 FUZZ_FROM=5000 npx vitest run src/lib/sync.fuzz.test.ts
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const COUNT = Number(env.FUZZ ?? 60);
const FROM = Number(env.FUZZ_FROM ?? 0);

describe('gerçek eşitleme, iki telefon', () => {
  it('hiçbir fincan ya da fotoğraf kaybolmaz; herkes aynı şeyi görür', async () => {
    const bad: string[] = [];
    for (let seed = 1 + FROM; seed <= FROM + COUNT; seed++) {
      const { problems, log } = await scenario(seed);
      if (problems.length) bad.push(`tohum ${seed}: ${problems.join('; ')}\n   ${log}`);
    }
    expect(bad).toEqual([]);
  }, 120000);
});
