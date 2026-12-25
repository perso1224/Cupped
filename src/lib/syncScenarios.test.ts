import { describe, expect, it, vi } from 'vitest';
import type { CupEntry } from './types';

// İki telefon, tek hesap: denetimde bulunan belirli kayıp senaryoları (sync.fuzz.test.ts ile aynı sahte ortam).

type Mods = { s: typeof import('./storage'); y: typeof import('./sync') };
type Phone = { mem: Map<string, string>; files: Set<string>; m: Mods };
type Row = { id: string; data: Partial<CupEntry>; deleted: boolean; updated_at: string; user_id: string };

let cur: Phone;
const cnt = { up: 0, down: 0, cupUpsert: 0, cupUpdate: 0, removes: 0 };
let killAt = Infinity; let stepNo = 0; class Killed extends Error {}
const step = () => { stepNo++; if (stepNo >= killAt) throw new Killed('öldü'); };
const reject = new Set<string>();
let afterFetch: (() => Promise<void>) | null = null;
let clock = 0;
let rows: Row[] = [];
let state: Record<string, unknown> | null = null;
let bucket = new Set<string>();
let failPct = 0;
let rand: (n: number) => number = () => 0;
let beforeUpsert: (() => Promise<void>) | null = null;
let during: (() => Promise<void>) | null = null;
let duringDown: (() => Promise<void>) | null = null;
let uid: string | null = 'u1'; // açık oturum
let accountGone = false; // hesap başka telefonda silindi: satır yok, yazma reddedilir
let loseCups = 0; // sıradaki fincan gönderimi: 1 hiç gitmez, 2 gider ama yanıtı gelmez
let rejectStatus = 413;
const stamp = () => new Date(Date.UTC(2026, 11, 1) + (clock += 1000)).toISOString();
/** İnternet: istek hiç gitmez (1) ya da gider ama yanıtı gelmez (2). */
const net = () => (rand(100) < failPct ? 1 + rand(2) : 0);

vi.mock('react-native', () => ({ Platform: { OS: 'web' }, AppState: { addEventListener: () => {} }, Appearance: { setColorScheme: () => {}, getColorScheme: () => 'light' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => cur.mem.get(k) ?? null,
    setItem: async (k: string, v: string) => { step(); cur.mem.set(k, v); },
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
// Karışık denemede silme/ekleme komşu fincanın puanını değiştirmesin (o da "düzenleme" sayılır, beklenen hal bilinmez olurdu)
let keepScores = false;
vi.mock('./rescore', async (real) => {
  const m = await real<typeof import('./rescore')>();
  return { ...m, rescoreAfter: (l: CupEntry[], from: string) => (keepScores ? l : m.rescoreAfter(l, from)) };
});
vi.mock('./reminders', () => ({ refreshReminder: async () => {} }));
vi.mock('./remotePhotos', () => ({
  uploadRemotePhoto: async (name: string) => {
    cnt.up++; step();
    if (reject.has(name)) throw Object.assign(new Error('red'), { status: rejectStatus });
    await during?.();
    const f = net();
    if (f !== 1) bucket.add(name);
    if (f) throw new Error('internet');
  },
  downloadRemotePhoto: async (name: string, target: { path: string }) => {
    cnt.down++; step();
    await duringDown?.();
    if (net() || !bucket.has(name)) return false;
    cur.files.add(target.path);
    return true;
  },
  removeRemotePhotos: async (names: string[]) => {
    cnt.removes++; step();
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
    step();
    if (this.table === 'cups' && this.op === 'upsert') cnt.cupUpsert += (this.body as unknown[]).length;
    if (this.table === 'cups' && this.op === 'update') cnt.cupUpdate++;
    if (this.table === 'cups' && this.op === 'upsert' && beforeUpsert) { const h = beforeUpsert; beforeUpsert = null; await h(); }
    let f = net();
    if (this.table === 'cups' && this.op === 'upsert' && loseCups) { f = loseCups; loseCups = 0; }
    const err = { data: null, error: new Error('internet') };
    if (!uid) return { data: null, error: new Error('anon') };
    if (accountGone) return this.op === 'select' ? { data: this.table === 'cups' ? [] : null, error: null } : { data: null, error: new Error('fk') };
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
    const out = JSON.parse(JSON.stringify(data.slice(this.from, this.to + 1)));
    if (this.table === 'cups' && this.op === 'select' && this.to !== Infinity && afterFetch) { const h = afterFetch; afterFetch = null; await h(); }
    return f ? err : { data: out, error: null };
  }
  then<T>(ok: (v: unknown) => T, bad?: (e: unknown) => T) {
    return this.run().then(ok, bad);
  }
}
vi.mock('./supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: uid ? { user: { id: uid } } : null }, error: null }), signOut: async () => { uid = null; }, onAuthStateChange: () => {} },
    rpc: async () => (net() ? { data: null, error: new Error('internet') } : { data: stamp(), error: null }),
    from: (t: string) => new Query(t),
  },
}));
vi.mock('./purchases', () => ({ linkPurchasesUser: async () => {} }));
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


async function restart(p: Phone) { // aynı veri, yeni süreç
  vi.resetModules(); killAt = Infinity; stepNo = 0; cur = p;
  p.m = { s: await import('./storage'), y: await import('./sync') };
}
function reset(seed = 1) { duringDown = null; uid = 'u1'; accountGone = false; loseCups = 0; rejectStatus = 413; rand = rng(seed); rows = []; state = null; bucket = new Set(); failPct = 0; reject.clear(); during = null; beforeUpsert = null; afterFetch = null; killAt = Infinity; stepNo = 0; }
const zero = () => { for (const k of Object.keys(cnt)) (cnt as Record<string, number>)[k] = 0; };

const go = async (p: Phone) => { cur = p; clock += 1000; return p.m.y.syncNow(); };
const list = async (p: Phone) => { cur = p; return p.m.s.loadEntries(); };
const one = async (p: Phone, id = 'c0') => (await list(p)).find((e) => e.id === id);
const add = async (p: Phone, id: string, photo = true) => { cur = p; const u = `cups/${id}.jpg`; if (photo) p.files.add(u); await p.m.s.saveEntry(make(id, Number(id.slice(1)), photo ? u : null)); };
const st = (p: Phone) => JSON.parse(p.mem.get('cupped.sync.v1') ?? '{}');
const edit = async (p: Phone, c: object, id = 'c0') => { await list(p); await p.m.s.updateEntry({ ...(await one(p, id))!, ...c }); };
const later = () => { clock += 3600000; };

describe('eşitleme: belirli kayıp senaryoları', () => {
  it('D1 A not düzenler (çevrimdışı), B fotoğraf değiştirir: B fotoğrafı yaşamalı', async () => {
    reset(); const a = await newPhone(); const b = await newPhone();
    await add(a, 'c0'); await go(a); await go(b); await go(a); later();
    await list(b); b.files.add('cups/new.jpg'); await b.m.s.updateEntry({ ...(await one(b))!, photoUri: 'cups/new.jpg' }); await go(b); later();
    await list(a); await a.m.s.updateEntry({ ...(await one(a))!, note: 'x' }); await go(a); await go(b); await go(a);
    expect(bucket.has('new.jpg')).toBe(true);
  });
  it('D2 eşzamanlı: A not eşitlerken B fotoğraf değiştirip eşitler', async () => {
    reset(); const a = await newPhone(); const b = await newPhone();
    await add(a, 'c0'); await go(a); await go(b); await go(a); later();
    await list(a); await a.m.s.updateEntry({ ...(await one(a))!, note: 'x' });
    afterFetch = async () => { await list(b); b.files.add('cups/new.jpg'); await b.m.s.updateEntry({ ...(await one(b))!, photoUri: 'cups/new.jpg' }); await go(b); cur = a; };
    await go(a); for (let i = 0; i < 3; i++) { later(); await go(b); await go(a); }
    const ph = (await one(b))!.photoUri!;
    expect(bucket.has(ph.split('/')[1])).toBe(true); expect(b.files.has(ph)).toBe(true);
  });
  it('D3 ilk eşitleme yarıda ölür: ilerleme kalmalı', async () => {
    reset(); const a = await newPhone(); for (let i = 0; i < 50; i++) await add(a, `c${i}`);
    const ups = [];
    for (let k = 0; k < 3; k++) { zero(); await restart(a); stepNo = 0; killAt = 40; await go(a); ups.push(cnt.up); killAt = Infinity; }
    expect(bucket.size).toBeGreaterThan(40);
  });
  it('D4 yanıtı kaybolan ekleme sonra silinir: geri gelmemeli', async () => {
    reset(); const a = await newPhone(); await add(a, 'c0', false); await go(a); await add(a, 'c1', false);
    beforeUpsert = async () => { killAt = stepNo + 1; };
    await go(a); await restart(a);
    await list(a); await a.m.s.deleteEntry('c1'); await go(a);
    expect((await list(a)).map((e) => e.id)).toEqual(['c0']);
  });
  it('"Her zamanki" geri alınınca hesaptan ve öbür telefondan da silinir (eşitleme önce çalıştıysa da, tam o anda da)', async () => {
    for (const during of [false, true]) {
      reset(); const b = await newPhone(); const a = await newPhone(); await add(a, 'c0', false); await go(a);
      const { saveUsual, undoUsual } = await import('./usualSave');
      cur = a;
      const saved = (await saveUsual({ method: 'filter', where: { kind: 'home' } }))!;
      if (during) beforeUpsert = async () => { cur = a; await undoUsual(saved); };
      await go(a);
      if (!during) { expect(rows.find((r) => r.id === saved.result.id)?.deleted).toBe(false); await go(b); expect(await list(b)).toHaveLength(2); cur = a; await undoUsual(saved); }
      for (let i = 0; i < 2; i++) { later(); await go(a); await go(b); }
      expect((await list(a)).map((e) => e.id)).toEqual(['c0']);
      expect((await list(b)).map((e) => e.id)).toEqual(['c0']);
      expect(rows.filter((r) => !r.deleted).map((r) => r.id)).toEqual(['c0']);
    }
  });
  it('D5 çevrimdışı sil + yedekten geri yükle: hesaptaki fotoğraf kalmalı', async () => {
    reset(); const a = await newPhone(); await add(a, 'c0'); await go(a); later(); await go(a); later();
    const bk = await list(a); await a.m.s.deleteEntry('c0');
    await a.m.s.importBackup(JSON.stringify({ app: 'Cupped', format: 1, entries: bk })); await go(a);
    expect(bucket.size).toBe(1);
  });
  it('D6 düzenleme ekranı açıkken B fotoğrafı değişir ve iner, 1 saat sonra kaydedilir', async () => {
    reset(); const a = await newPhone(); const b = await newPhone();
    await add(a, 'c0'); await go(a); await go(b); await go(a); later();
    const orig = (await one(a))!;
    await list(b); b.files.add('cups/new.jpg'); await b.m.s.updateEntry({ ...(await one(b))!, photoUri: 'cups/new.jpg' }); await go(b);
    await go(a); later(); await go(a);
    await a.m.s.updateEntry({ ...orig, note: 'y' }); await go(a); await go(b); await go(a);
    expect(b.files.size).toBe(1);
  });
  it('D9 yedekten geri + girişte fotoğraf birleşirken silinir: geri gelmemeli', async () => {
    reset(); const a = await newPhone(); await add(a, 'c0'); await go(a); const bk = await list(a);
    const n = await newPhone(); await n.m.s.importBackup(JSON.stringify({ app: 'Cupped', format: 1, entries: bk }));
    await n.m.s.updateEntry({ ...(await one(n))!, note: 'z' });
    beforeUpsert = async () => { await n.m.s.deleteEntry('c0'); };
    await go(n); await go(n);
    expect((await list(n)).length).toBe(0);
  });
  it('D10 okunamayan kayıt: hesaptan silinmemeli', async () => {
    reset(); const a = await newPhone(); await add(a, 'c0', false); await add(a, 'c1', false); await go(a);
    for (const [k, v] of a.mem) if (v.includes('"c1"') && v.startsWith('[')) { const l = JSON.parse(v); l.find((e: CupEntry) => e.id === 'c1').method = 'gelecek'; a.mem.set(k, JSON.stringify(l)); }
    await restart(a); await list(a); await go(a);
    expect(rows.every((r) => !r.deleted)).toBe(true);
  });
  it('D11 indirirken ölür: indirilenler geri yüklenmemeli', async () => {
    reset(); const a = await newPhone(); for (let i = 0; i < 20; i++) await add(a, `c${i}`); await go(a);
    const b = await newPhone(); stepNo = 0; killAt = 14; await go(b); await restart(b); zero(); await go(b);
  });
  it('yedekleme durumu: önce bekleyenler, eşitlenince sıfır ve saat', async () => {
    reset(); const a = await newPhone(); await add(a, 'c0'); await add(a, 'c1', false);
    expect(await a.m.y.backupStatus()).toEqual({ lastAt: null, cups: 2, photos: 1 });
    await go(a);
    expect(await a.m.y.backupStatus()).toEqual({ lastAt: expect.any(Number), cups: 0, photos: 0 });
    await a.m.s.deleteEntry('c1');
    expect((await a.m.y.backupStatus())?.cups).toBe(1);
  });
  it('D13 A yeni fotoğraf eşitlerken B not düzenler: yeni fotoğraf kalmalı', async () => {
    reset(); const a = await newPhone(); const b = await newPhone();
    await add(a, 'c0'); await go(a); await go(b); await go(a); later();
    await list(a); a.files.add('cups/new.jpg'); await edit(a, { photoUri: 'cups/new.jpg' });
    afterFetch = async () => { await edit(b, { note: 'x' }); await go(b); cur = a; };
    await go(a); for (let i = 0; i < 3; i++) { later(); await go(a); await go(b); }
    expect((await one(a))!.photoUri).toBe('cups/new.jpg');
  });
  it('D14 fotoğraf sunucusu kapalıyken giden fincanların fotoğrafı: yarıda kesilen yükleme ilerler', async () => {
    reset(); const a = await newPhone();
    for (let i = 0; i < 60; i++) await add(a, `c${i}`);
    during = async () => { throw new Error('503'); };
    await go(a); during = null;
    zero();
    for (let k = 0; k < 3; k++) { later(); cur = a; stepNo = 0; killAt = 50; await go(a).catch(() => {}); await restart(a); }
    expect(st(a).photos.length).toBeGreaterThan(0);
  });
  it('D16 A iki fincan düzenlerken B birini değiştirir: A düzenlemesi kaybolmaz', async () => {
    reset(); const a = await newPhone(); const b = await newPhone();
    await add(a, 'c0', false); await add(a, 'c1', false); await go(a); await go(b); await go(a); later();
    await edit(a, { note: 'A0' }, 'c0'); await edit(a, { note: 'A1' }, 'c1');
    afterFetch = async () => { await edit(b, { rating: 2 }, 'c0'); await go(b); cur = a; };
    await go(a); for (let i = 0; i < 3; i++) { later(); await go(a); await go(b); }
    expect([(await one(a, 'c0'))!.note, (await one(a, 'c1'))!.note]).toEqual(['A0', 'A1']);
    expect([(await one(b, 'c0'))!.note, (await one(b, 'c1'))!.note]).toEqual(['A0', 'A1']);
  });
  it('D17 silip yedekten dönen fotoğrafsız fincan: fotoğraf hesaptan telefona geri iner', async () => {
    reset(); const a = await newPhone(); await add(a, 'c0'); await go(a); later(); await go(a); later();
    const bk = await list(a); await a.m.s.deleteEntry('c0');
    await a.m.s.importBackup(JSON.stringify({ app: 'Cupped', format: 1, entries: bk }));
    for (let i = 0; i < 3; i++) { await go(a); later(); }
    expect((await one(a))!.photoUri).toBe('cups/c0.jpg'); expect(a.files.has('cups/c0.jpg')).toBe(true);
    expect(await a.m.y.hasUnsyncedCups()).toBe(false);
  });
  it('D18 başka telefonda silinen fincanın fotoğraf dosyası bu telefonda da kalmaz', async () => {
    reset(); const a = await newPhone(); const b = await newPhone(); await add(a, 'c0'); await go(a); await go(b);
    expect(b.files.has('cups/c0.jpg')).toBe(true);
    await list(a); await a.m.s.deleteEntry('c0'); await go(a); await go(b);
    expect(await list(b)).toEqual([]); expect(b.files.size).toBe(0);
  });
  // Yeni sürüm yeni bir yöntem getirir; B güncel, A henüz eski
  const upgrade = async (p: Phone) => { await restart(p); (((await import('./types')).METHODS as unknown) as string[]).push('gelecek'); };
  it('D19 A eski sürümdeyken B yeni yöntemle fincan ekler: A güncellenince fincan gelir', async () => {
    reset(); const a = await newPhone(); const b = await newPhone(); await add(a, 'c0', false); await go(a); await go(b);
    await upgrade(b); cur = b; await b.m.s.saveEntry({ ...make('c1', 1, null), method: 'gelecek' as never }); await go(b);
    later(); await go(a); later(); await go(a);
    expect((await list(a)).map((e) => e.id)).toEqual(['c0']);
    await upgrade(a); await go(a);
    expect((await list(a)).map((e) => e.id).sort()).toEqual(['c0', 'c1']);
  });
  it('D20 A okuyamazken B fincanı düzenler: A güncellenince B düzenlemesi kalır', async () => {
    reset(); const a = await newPhone(); const b = await newPhone(); await upgrade(a); cur = a; await a.m.s.saveEntry({ ...make('c0', 0, null), method: 'gelecek' as never }); await go(a);
    await upgrade(b); await go(b);
    await restart(a); await list(a); await go(a); // uygulama eski sürüme döndü
    later(); await edit(b, { note: 'B' }); await go(b); later(); await list(a); await go(a);
    await upgrade(a); await list(a); await go(a); await go(b);
    expect((await one(a))!.note).toBe('B'); expect((await one(b))!.note).toBe('B');
  });
  it('D21 B daha yeni sürümle düzenler, A ara sürüme güncellenip baştan çeker: B düzenlemesi ezilmez', async () => {
    reset(); const a = await newPhone(); const b = await newPhone(); await add(a, 'c0', false); await go(a); await go(b); later(); await go(a); later();
    await upgrade(b); await edit(b, { method: 'gelecek' }); await go(b); later(); await go(a);
    await restart(a); (((await import('./types')).METHODS as unknown) as string[]).push('ara'); later(); await go(a);
    expect(rows.find((r) => r.id === 'c0')!.data.method).toBe('gelecek');
    await upgrade(a); later(); await go(a);
    expect((await one(a))!.method).toBe('gelecek');
  });
  it('D15 okunamayan kayıt çıkışı engellemez', async () => {
    reset(); const a = await newPhone(); await add(a, 'c0', false); await add(a, 'c1', false); await go(a); await go(a); later();
    const key = [...a.mem.keys()].find((k) => a.mem.get(k)!.startsWith('[{') && !/backup|yedek/.test(k))!;
    const l = JSON.parse(a.mem.get(key)!); l.find((x: CupEntry) => x.id === 'c0').method = 'future_method';
    a.mem.set(key, JSON.stringify(l)); await restart(a); await list(a);
    await go(a); later(); await go(a);
    expect(await a.m.y.hasUnsyncedCups()).toBe(false);
  });

  // ---- 24 Ara gece denetimi ----
  const del = async (p: Phone, id: string) => { await list(p); await p.m.s.deleteEntry(id); };
  const ids = async (p: Phone) => (await list(p)).map((e) => e.id).sort();
  const live = () => rows.filter((x) => !x.deleted).map((x) => x.id).sort();
  const deadLine = () => { loseCups = 2; };

  it('E1 A eklemenin yanıtını kaybeder, B siler: geri gelmemeli', async () => {
    reset(); const a = await newPhone(); const b = await newPhone(); await add(a, 'c9', false); await go(a); await go(b);
    await add(a, 'c0'); deadLine(); expect(await go(a)).toBe('error');
    await go(b); await del(b, 'c0'); await go(b); await restart(a); await go(a); await go(b);
    expect(live()).toEqual(['c9']); expect(await ids(a)).toEqual(['c9']);
  });
  it('E1b aynısı ama B düzenler: B düzenlemesi kalır', async () => {
    reset(); const a = await newPhone(); const b = await newPhone();
    await add(a, 'c0'); deadLine(); await go(a); await go(b); await edit(b, { note: 'B' }); await go(b); await go(a); await go(b);
    expect((await one(a))!.note).toBe('B'); expect((await one(b))!.note).toBe('B');
  });
  it('E1c yanıt kaybolduktan sonra A düzenler, B siler: düzenleme kalır', async () => {
    reset(); const a = await newPhone(); const b = await newPhone();
    await add(a, 'c0', false); deadLine(); await go(a); await go(b); await del(b, 'c0'); await go(b);
    await edit(a, { note: 'A' }); await go(a);
    expect((await one(a))!.note).toBe('A'); expect(live()).toEqual(['c0']);
  });
  it('E1d eskiden silinip yedekten geri yüklenen fincan, istek hiç gitmese de silinmez', async () => {
    reset(); const a = await newPhone(); await add(a, 'c0', false); await go(a); const bk = await list(a); await del(a, 'c0'); await go(a);
    for (const fresh of [false, true]) {
      const n = fresh ? await newPhone() : a; cur = n;
      await n.m.s.importBackup(JSON.stringify({ app: 'Cupped', format: 1, entries: bk }));
      for (let i = 0; i < 2; i++) { loseCups = 1; expect(await go(n)).toBe('error'); await restart(n); }
      expect(await go(n)).toBe('ok'); expect(await ids(n)).toEqual(['c0']); expect(live()).toEqual(['c0']);
      await del(n, 'c0'); await go(n);
    }
  });
  it('E2 yanıtı kaybolan 3+ yeni fincan silinince geri gelmez', async () => {
    reset(); const a = await newPhone(); for (let i = 0; i < 4; i++) await add(a, `c${i}`);
    deadLine(); await go(a); for (let i = 0; i < 4; i++) await del(a, `c${i}`);
    await restart(a); await go(a); await go(a);
    expect(await ids(a)).toEqual([]); expect(live()).toEqual([]);
  });
  it('E2b liste silinmeden boş görünürse hesaptakiler yine korunur; yalnız gerçekten silinen gider', async () => {
    reset(); const a = await newPhone(); for (let i = 0; i < 5; i++) await add(a, `c${i}`, false);
    await go(a); await del(a, 'c4'); a.mem.set('cupped.entries.v1', '[]'); await restart(a); await go(a);
    expect(live()).toEqual(['c0', 'c1', 'c2', 'c3']); expect(await ids(a)).toEqual(['c0', 'c1', 'c2', 'c3']);
  });
  it('E2c silinip yedekten geri yüklenen fincan "silindi" sayılmaz', async () => {
    reset(); const a = await newPhone(); for (let i = 0; i < 4; i++) await add(a, `c${i}`, false);
    await go(a); const bk = await list(a); await del(a, 'c0');
    await a.m.s.importBackup(JSON.stringify({ app: 'Cupped', format: 1, entries: bk })); await go(a);
    a.mem.set('cupped.entries.v1', '[]'); await restart(a); await go(a);
    expect(live()).toHaveLength(4);
  });
  it('E3 reddedilen fotoğraf "yedekte" görünmez, açılışta bir kez yeniden denenir', async () => {
    reset(); const a = await newPhone(); await add(a, 'c0'); await add(a, 'c1'); reject.add('c0.jpg');
    expect(await go(a)).toBe('ok');
    expect((await a.m.y.backupStatus())!.photos).toBe(1);
    zero(); await go(a); expect(cnt.up).toBe(0);
    reject.clear(); await restart(a); await go(a);
    expect(bucket.has('c0.jpg')).toBe(true); expect((await a.m.y.backupStatus())!.photos).toBe(0);
  });
  it('E3a reddedilen fotoğraf varken çıkış sormadan silmez; kabul edilince çıkar, kayıp yoksa hiç sormaz', async () => {
    reset(); const a = await newPhone(); await add(a, 'c0'); await add(a, 'c1'); reject.add('c0.jpg'); await go(a);
    const auth = await import('./auth');
    expect(await auth.signOut()).toBe('photosOnly');
    expect(a.files.has('cups/c0.jpg')).toBe(true); expect(await ids(a)).toEqual(['c0', 'c1']);
    expect(await a.m.y.phoneOnlyPhotos()).toEqual(['cups/c0.jpg']);
    expect(await auth.signOut(['cups/c0.jpg'])).toBe('ok'); expect(await ids(a)).toEqual([]);
    reset(); const b = await newPhone(); await add(b, 'c0'); await go(b);
    expect(await b.m.y.phoneOnlyPhotos()).toEqual([]); expect(await (await import('./auth')).signOut()).toBe('ok');
  });
  it('E3b adı geçerli fotoğrafa 400: gitmemiş sayılır (çıkışta sessizce silinmesin)', async () => {
    reset(); const a = await newPhone(); await add(a, 'c0'); reject.add('c0.jpg'); rejectStatus = 400;
    await go(a); expect(await a.m.y.hasUnsyncedCups()).toBe(true);
    reject.clear(); await go(a); expect(bucket.has('c0.jpg')).toBe(true);
  });
  it('E3c 429: fincanlar gider, fotoğraf bekler, yer açılınca gider', async () => {
    reset(); const a = await newPhone(); for (let i = 0; i < 6; i++) { await add(a, `c${i}`); reject.add(`c${i}.jpg`); } rejectStatus = 429;
    zero(); expect(await go(a)).toBe('ok'); expect(cnt.up).toBe(3); expect(live()).toHaveLength(6); expect(await a.m.y.hasUnsyncedCups()).toBe(true);
    reject.clear(); await go(a); expect(bucket.size).toBe(6); expect(await a.m.y.hasUnsyncedCups()).toBe(false);
  });
  for (const forced of [true, false])
    it(`E4 eşitleme sürerken ${forced ? '"yine de çık"' : 'çıkış'}, bir fincan ekle, yeniden gir: hesaptakiler silinmez`, async () => {
      reset(); const a = await newPhone(); for (let i = 0; i < 5; i++) await add(a, `c${i}`); await go(a);
      const auth = await import('./auth');
      // İnemeyen bir fotoğraf var: eşitleme indirme adımındayken oturum kapanır
      a.files.delete('cups/c0.jpg'); bucket.delete('c0.jpg');
      let gate = () => {}; const wait = new Promise<void>((ok) => { gate = ok; });
      let reached = () => {}; const at = new Promise<void>((ok) => { reached = ok; });
      let running: Promise<unknown> = Promise.resolve();
      const start = async () => { duringDown = async () => { reached(); await wait; }; running = a.m.y.syncNow(); await at; };
      const tick = () => new Promise((ok) => setTimeout(ok, 5));
      if (forced) {
        await start();
        const out = auth.forceSignOut(); await tick(); gate(); await out;
      } else {
        // Çıkış onaylandı, oturum kapanırken zamanlanmış bir eşitleme başlar
        const { supabase } = await import('./supabase'); const real = supabase.auth.signOut;
        supabase.auth.signOut = (async () => { await Promise.race([start(), tick()]); uid = null; }) as unknown as typeof real;
        const out = auth.signOut(); await tick(); await tick(); await tick(); gate(); expect(await out).toBe('ok'); supabase.auth.signOut = real;
      }
      await running;
      expect(a.mem.has('cupped.sync.v1')).toBe(false);
      await add(a, 'c8', false); uid = 'u1'; await go(a);
      expect(live().filter((x) => x < 'c5')).toEqual(['c0', 'c1', 'c2', 'c3', 'c4']); expect(live()).toContain('c8');
    });
  it('E5 fincan dosyası boş kalmış (yazarken kapanma): yedekten döner, son fincan hesaptan silinmez', async () => {
    for (const broken of ['', '[{"id":"c0"']) {
      reset(); const a = await newPhone(); for (let i = 0; i < 3; i++) await add(a, `c${i}`, false); await go(a);
      a.mem.set('cupped.entries.v1', broken); await restart(a);
      expect(await ids(a)).toEqual(['c0', 'c1']); // ekranda yedek
      await add(a, 'c7', false); await go(a);
      expect(live()).toEqual(['c0', 'c1', 'c2', 'c7']); expect(await ids(a)).toEqual(['c0', 'c1', 'c2', 'c7']);
    }
  });
  it('E6 hesap A telefonunda silinir, B girişli: B fincanları kalır, yeni hesaba hepsi gider', async () => {
    reset(); const a = await newPhone(); const b = await newPhone(); for (let i = 0; i < 4; i++) await add(a, `c${i}`); await go(a); await go(b);
    rows = []; bucket.clear(); accountGone = true; await add(b, 'c5'); await go(b); await restart(b); await go(b);
    expect(await ids(b)).toHaveLength(5); uid = null; expect(await go(b)).toBe('signedOut'); expect(await ids(b)).toHaveLength(5);
    accountGone = false; uid = 'u2'; await go(b); expect(live()).toHaveLength(5); expect(bucket.size).toBe(5);
  });
  it('E7 telefon saatleri 3 gün farklı: düzenleme ve silmeler doğru gider', async () => {
    reset(); vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const a = await newPhone(); const b = await newPhone();
      const at = async (p: Phone, d: number, f: () => Promise<unknown>) => { vi.setSystemTime(Date.UTC(2026, 11, 1 + d)); cur = p; await f(); await go(p); };
      await at(a, 3, async () => { await add(a, 'c0'); await add(a, 'c1'); }); await at(b, -3, async () => {});
      await at(b, -3, () => edit(b, { note: 'B' })); await at(a, 3, async () => {}); expect((await one(a))!.note).toBe('B');
      await at(a, 3, () => edit(a, { note: 'A' })); await at(b, -3, async () => {}); expect((await one(b))!.note).toBe('A');
      await at(b, -3, () => del(b, 'c1')); await at(a, 3, async () => {}); expect(await ids(a)).toEqual(['c0']);
    } finally { vi.useRealTimers(); }
  });
  it('E8 80. harfte kesilen emoji yarım kalmaz (veritabanı reddedince bütün eşitleme dururdu)', async () => {
    reset(); const a = await newPhone(); cur = a;
    await a.m.s.saveEntry({ ...make('c0', 0, null), origin: `${'x'.repeat(79)}☕😀`.replace('☕', '').slice(0, 80) }); await go(a);
    expect(rows[0].data.origin).toBe('x'.repeat(79));
  });

  // ---- ikinci denetim ----
  const corrupt = async (p: Phone) => { p.mem.set('cupped.entries.v1', '[{"id":"c0"'); await restart(p); };
  const quiet = async (p: Phone) => { later(); await go(p); later(); await go(p); };
  it('R1 bozuk dosya: B düzenlemesi, yedekten dönen eski halle ezilmez', async () => {
    reset(); const a = await newPhone(); const b = await newPhone(); for (let i = 0; i < 4; i++) await add(a, `c${i}`, false); await go(a); await go(b); await quiet(a);
    await edit(b, { note: 'B' }, 'c1'); await go(b); await corrupt(a); await add(a, 'c7', false); await go(a); await go(b);
    expect((await one(b, 'c1'))!.note).toBe('B'); expect((await one(a, 'c1'))!.note).toBe('B'); expect(live()).toEqual(['c0', 'c1', 'c2', 'c3', 'c7']);
  });
  it('R2 bozuk dosya: B sildiği fincan geri gelmez', async () => {
    reset(); const a = await newPhone(); const b = await newPhone(); for (let i = 0; i < 4; i++) await add(a, `c${i}`, false); await go(a); await go(b); await quiet(a);
    await del(b, 'c1'); await go(b); await corrupt(a); await add(a, 'c7', false); await go(a); await go(b);
    expect(live()).toEqual(['c0', 'c2', 'c3', 'c7']);
  });
  it('R3 bozuk dosya: burada silinip henüz gitmemiş fincan geri inmez', async () => {
    reset(); const a = await newPhone(); for (let i = 0; i < 4; i++) await add(a, `c${i}`, false); await go(a); await quiet(a);
    await del(a, 'c1'); await add(a, 'c5', false); await corrupt(a); await add(a, 'c7', false); await go(a);
    expect(live()).not.toContain('c1');
  });
  it('R4 silinip yedekten geri yüklenen fincanlar, dosya kaybolursa hesaptan silinmez', async () => {
    reset(); const a = await newPhone(); for (let i = 0; i < 4; i++) await add(a, `c${i}`, false); await go(a); const bk = await list(a);
    for (let i = 0; i < 4; i++) await del(a, `c${i}`);
    await a.m.s.importBackup(JSON.stringify({ app: 'Cupped', format: 1, entries: bk }));
    a.mem.delete('cupped.entries.v1'); a.mem.delete('cupped.entries.v1.bak'); await restart(a); await go(a);
    expect(live()).toHaveLength(4);
  });
  it('R5 reddedilen fotoğraf yeniden denenirken B yeni fotoğrafı ezilmez', async () => {
    reset(); const a = await newPhone(); const b = await newPhone(); await add(a, 'c0'); reject.add('c0.jpg'); await go(a); await go(b); await quiet(a);
    await list(b); b.files.add('cups/new.jpg'); await edit(b, { photoUri: 'cups/new.jpg' }); await go(b);
    await restart(a); await edit(a, { note: 'x' }); await go(a); await go(b);
    expect((await one(b))!.photoUri).toBe('cups/new.jpg'); expect(bucket.has('new.jpg')).toBe(true); expect(b.files.has('cups/new.jpg')).toBe(true);
  });
  it('R6 yanıtı kaybolan eklemede reddedilen fotoğraf bir kez sayılır', async () => {
    reset(); const a = await newPhone(); await add(a, 'c0'); reject.add('c0.jpg');
    for (let i = 0; i < 3; i++) { loseCups = 1; await go(a); } await go(a);
    expect((await a.m.y.backupStatus())!.photos).toBe(1);
  });
  it('R6b yeniden denemede kabul edilen fotoğraf "bekliyor" görünmez', async () => {
    reset(); const a = await newPhone(); await add(a, 'c0'); reject.add('c0.jpg'); loseCups = 1; await go(a); reject.clear(); await go(a);
    expect(bucket.has('c0.jpg')).toBe(true); expect((await a.m.y.backupStatus())!.photos).toBe(0);
  });
  it('R7 "yine de çık", eşitleme 10 sn sonra biter: eski hesabın fincanı sonraki hesaba geçmez', async () => {
    reset(); const b = await newPhone(); await add(b, 'c1', false); await go(b);
    const a = await newPhone(); cur = a; const auth = await import('./auth');
    let gate = () => {}; const wait = new Promise<void>((ok) => { gate = ok; });
    afterFetch = () => wait; const running = a.m.y.syncNow(); await new Promise((ok) => setTimeout(ok, 5));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try { const out = auth.forceSignOut(); await vi.advanceTimersByTimeAsync(10_001); await out; } finally { vi.useRealTimers(); }
    gate(); await running; await new Promise((ok) => setTimeout(ok, 5));
    expect(await ids(a)).toEqual([]);
    rows = []; state = null; uid = 'u2'; await go(a); expect(live()).toEqual([]);
  });
  it('R8 iki kez "çıkış": veri kaybolmaz, yeniden girişte hepsi iner', async () => {
    reset(); const a = await newPhone(); for (let i = 0; i < 4; i++) await add(a, `c${i}`); await go(a); const auth = await import('./auth');
    await Promise.all([auth.signOut(), auth.signOut()]); await Promise.all([auth.forceSignOut(), auth.forceSignOut()]); await new Promise((ok) => setTimeout(ok, 5));
    uid = 'u1'; await go(a); expect(await ids(a)).toHaveLength(4); expect(live()).toHaveLength(4); expect(bucket.size).toBe(4);
  });
  it('R9 çıkıştan sonra silinenler listesi sonraki girişte iş görmez', async () => {
    reset(); const a = await newPhone(); for (let i = 0; i < 4; i++) await add(a, `c${i}`, false); await go(a); const auth = await import('./auth');
    for (let i = 0; i < 4; i++) await del(a, `c${i}`);
    await auth.forceSignOut(); await new Promise((ok) => setTimeout(ok, 5)); uid = 'u1'; await go(a); expect(live()).toHaveLength(4); expect(await ids(a)).toHaveLength(4);
  });

  // Uzun deneme: FUZZ2=600 npx vitest run src/lib/syncScenarios.test.ts -t karışık
  const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
  it('karışık: iki telefon, kayıp yanıt, silme, yedek, bozuk dosya, zorla çıkış, reddedilen fotoğraf', async () => {
    keepScores = true; const bad: string[] = [];
    const from = Number(env.FUZZ2_FROM ?? 0);
    for (let seed = from + 1; seed <= from + Number(env.FUZZ2 ?? 25); seed++) {
      reset(seed); const r = rng(seed * 31 + 7); const ph = [await newPhone(), await newPhone()];
      const auth = [] as (typeof import('./auth'))[]; const log: string[] = [];
      const boot = async (i: number) => { await restart(ph[i]); auth[i] = await import('./auth'); };
      await boot(0); await boot(1);
      let n = 0; let bk: CupEntry[] = [];
      // Fincan başına: silindi mi; notu her düzenlemede artan sayı. Çakışan (iki telefon da eşitlenmemişken) işlemler ayrı sayılır.
      const touched = new Map<string, Set<number>>(); const loose = new Set<string>();
      const settled = async () => { for (let k = 0; k < 3; k++) for (const i of [0, 1]) { later(); expect(await go(ph[i])).toBe('ok'); } touched.clear(); };
      const want = new Map<string, string | null>(); // beklenen not; null = silinmiş
      const wantPhoto = new Map<string, string | null>();
      const note = (id: string, i: number) => { const t = touched.get(id) ?? new Set(); t.add(i); touched.set(id, t); if (t.size > 1) loose.add(id); };
      const check = async (tag: string) => {
        for (const i of [0, 1]) {
          const l = new Map((await list(ph[i])).map((e) => [e.id, e]));
          for (const [id, w] of want) {
            if (loose.has(id)) continue;
            const e = l.get(id);
            if (w === null ? e : !e || (e.note ?? '') !== w) bad.push(`${seed} ${tag} t${i} ${id}: beklenen ${w}, olan ${e ? e.note : 'yok'} | ${log.join(' ')}`);
            else if (e && (e.photoUri ?? null) !== wantPhoto.get(id)) bad.push(`${seed} ${tag} t${i} ${id}: foto ${wantPhoto.get(id)} olan ${e.photoUri} | ${log.join(' ')}`);
            else if (e?.photoUri && !reject.has(e.photoUri.split('/')[1]) && !bucket.has(e.photoUri.split('/')[1])) bad.push(`${seed} ${tag} ${id}: hesapta fotoğraf yok | ${log.join(' ')}`);
          }
          if (JSON.stringify([...l.keys()].sort()) !== JSON.stringify(live())) bad.push(`${seed} ${tag} t${i}: hesaptan farklı ${[...l.keys()].sort()} / ${live()} | ${log.join(' ')}`);
        }
        const rej = st(ph[0]).rejected ?? []; if (new Set(rej).size !== rej.length) bad.push(`${seed} reddedilen tekrarlı`);
      };
      const before = bad.length; for (let round = 0; round < 5 && bad.length === before; round++) {
        for (let k = 0; k < 10; k++) {
          const i = r(2); const p = ph[i]; const l = await list(p); const e = l[r(Math.max(1, l.length))]; const op = r(12);
          if (op < 2 || !e) { const id = `c${n++}`; const f = r(2) === 0; if (f && r(4) === 0) reject.add(`${id}.jpg`); await add(p, id, f); want.set(id, ''); wantPhoto.set(id, f ? `cups/${id}.jpg` : null); note(id, i); log.push(`${i}+${id}`); }
          else if (op < 4) { const w = `n${n++}`; await edit(p, { note: w }, e.id); want.set(e.id, w); note(e.id, i); log.push(`${i}~${e.id}`); }
          else if (op === 4) { const u = `cups/p${n++}.jpg`; p.files.add(u); await edit(p, { photoUri: u }, e.id); wantPhoto.set(e.id, u); note(e.id, i); log.push(`${i}F${e.id}`); }
          else if (op === 5) { await del(p, e.id); want.set(e.id, null); note(e.id, i); log.push(`${i}-${e.id}`); }
          else if (op === 6) { bk = l; log.push(`${i}yedek`); }
          else if (op === 7 && r(3) === 0 && bk.length) {
            // Aynı yedek iki telefona: geri gelen fincanın içeriği serbest, ama telefonlar ve hesap aynı olmalı
            const have = new Set(l.map((x) => x.id)); for (const x of bk) if (!have.has(x.id)) loose.add(x.id);
            cur = p; await p.m.s.importBackup(JSON.stringify({ app: 'Cupped', format: 1, entries: bk })); log.push(`${i}geri`);
          } else if (op === 8) { await boot(i); log.push(`${i}aç`); }
          else if (op === 9 && env.FUZZ2_CORRUPT !== '0' && r(2) === 0) {
            // Yalnız son yazma eşitlenmişken: yedek bir kayıt geridedir, eşitlenmemiş son değişiklik zaten kurtarılamaz
            for (let j = 0; j < 2; j++) { later(); await go(p); }
            const w = await list(p); if (w.length) { const id = `c${n++}`; await add(p, id, false); await go(p); await go(p); want.set(id, ''); wantPhoto.set(id, null); note(id, i);
              p.mem.set('cupped.entries.v1.bak', p.mem.get('cupped.entries.v1')!);
              const stale = JSON.parse(p.mem.get('cupped.entries.v1.bak')!) as CupEntry[]; const cut = r(2) ? stale.filter((x) => x.id !== id) : stale;
              p.mem.set('cupped.entries.v1.bak', JSON.stringify(cut)); 
              if (r(2)) { const o = ph[1 - i]; await go(o); const x = (await list(o))[0]; if (x && x.id !== id) { if (r(2)) { await del(o, x.id); want.set(x.id, null); } else { const v = `n${n++}`; await edit(o, { note: v }, x.id); want.set(x.id, v); } note(x.id, 1 - i); await go(o); log.push(`${1 - i}*${x.id}`); } }
              p.mem.set('cupped.entries.v1', '[{"i'); await boot(i); const id2 = `c${n++}`; await add(p, id2, false); want.set(id2, ''); wantPhoto.set(id2, null); note(id2, i); log.push(`${i}BOZUK`); }
          } else if (op === 10 && r(3) === 0) {
            later(); await go(p); await go(p); cur = p;
            if (!(await p.m.y.hasUnsyncedCups())) { const pr = p.mem.get('cupped.profile.v1')!; const slow = p.m.y.syncNow(); await Promise.all([auth[i].forceSignOut(), r(2) ? auth[i].forceSignOut() : null]); await slow; await new Promise((ok) => setTimeout(ok, 1)); p.mem.set('cupped.profile.v1', pr); uid = 'u1'; log.push(`${i}ÇIK`); for (const x of rows) if (!x.deleted && x.data.photoUri && reject.has(x.data.photoUri.split('/')[1])) loose.add(x.id); }
          } else { loseCups = r(3) === 0 ? 1 + r(2) : 0; failPct = r(4) === 0 ? 25 : 0; const res = await go(p); loseCups = 0; failPct = 0; log.push(`${i}S${res === 'ok' ? '' : '!'}`); }
        }
        await settled(); await check(`tur${round}`); log.push('||');
      }
    }
    keepScores = false; expect(bad.slice(0, 6), `${new Set(bad.map((x) => x.split(' ')[0])).size} tohum`).toEqual([]);
  }, 120000);
});
