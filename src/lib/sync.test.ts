import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CupEntry } from './types';

// Hesap eşitlemesi: telefon (storage) ve hesap (Supabase) bellek içi sahtelerle denenir.

type Row = Record<string, unknown>;
const db: { cups: Row[]; user_state: Row[] } = { cups: [], user_state: [] };
const bucketFiles = new Set<string>();
const kv = new Map<string, string>();
const phone = {
  entries: [] as CupEntry[],
  photos: new Set<string>(),
  profile: null as unknown,
  metrics: { trialStartedAt: null as string | null } as Record<string, unknown>,
  failRead: false,
  settings: {} as unknown,
  counters: {} as unknown,
};
let entriesChanged: (() => void)[] = [];
let appState: ((s: string) => void)[] = [];
const calls = { reminder: 0, uploads: [] as string[] };
let session: { user: { id: string } } | null = { user: { id: 'u1' } };
let authError: Error | null = null;
let failCupsUpsert = false;
let failCupsUpdate = false;
let failRowCheck = false; // yazmadan hemen önceki "hesapta değişti mi" okuması
let failApply = false;
let failStateUpdate = false;
let failR2DeleteAll = false;
let uploadStatus = 0; // 0 = başarılı

/** Supabase sorgu zincirinin küçük bir taklidi (yalnız eşitlemenin kullandığı adımlar). */
class Query {
  private filters: ((r: Row) => boolean)[] = [];
  private op: 'select' | 'upsert' | 'update' = 'select';
  private payload: unknown;
  private rangeFrom = 0;
  private rangeTo = Infinity;
  private one = false;
  private byId = false;
  constructor(private table: 'cups' | 'user_state') {}
  select() {
    return this;
  }
  gt(col: string, v: string) {
    this.filters.push((r) => String(r[col]) > v);
    return this;
  }
  eq(col: string, v: unknown) {
    this.filters.push((r) => r[col] === v);
    return this;
  }
  in(col: string, vs: unknown[]) {
    this.byId = true;
    this.filters.push((r) => vs.includes(r[col]));
    return this;
  }
  order() {
    return this;
  }
  range(a: number, b: number) {
    this.rangeFrom = a;
    this.rangeTo = b;
    return this;
  }
  upsert(rows: Row | Row[]) {
    this.op = 'upsert';
    this.payload = rows;
    return this;
  }
  update(patch: Row) {
    this.op = 'update';
    this.payload = patch;
    return this;
  }
  maybeSingle() {
    this.one = true;
    return this;
  }
  single() {
    return this.maybeSingle();
  }
  then<T>(ok: (v: { data: unknown; error: unknown }) => T, bad?: (e: unknown) => T) {
    return Promise.resolve(this.run()).then(ok, bad);
  }
  private run(): { data: unknown; error: unknown } {
    const rows = db[this.table];
    if (this.op === 'upsert') {
      if (this.table === 'cups' && failCupsUpsert) return { data: null, error: new Error('offline') };
      const list = Array.isArray(this.payload) ? (this.payload as Row[]) : [this.payload as Row];
      const key = this.table === 'cups' ? 'id' : 'user_id';
      for (const r of list) {
        const i = rows.findIndex((x) => x[key] === r[key]);
        // Deneme başlangıcı hesapta ilk yazılan kalır (sunucu tetikleyicisi gibi)
        const merged = i >= 0 ? { ...rows[i], ...r, trial_started_at: rows[i].trial_started_at ?? r.trial_started_at } : r;
        if (i >= 0) rows[i] = merged;
        else rows.push(merged);
      }
      return { data: this.one || this.table === 'user_state' ? rows.find((x) => x.user_id === (list[0] as Row).user_id) : null, error: null };
    }
    const hit = rows.filter((r) => this.filters.every((f) => f(r)));
    if (this.op === 'update') {
      if (this.table === 'cups' && failCupsUpdate) return { data: null, error: new Error('offline') };
      if (this.table === 'user_state' && failStateUpdate) return { data: null, error: { code: '42501', message: 'rls' } };
      for (const r of hit) Object.assign(r, this.payload);
      return { data: null, error: null };
    }
    if (this.table === 'cups' && this.byId && failRowCheck) return { data: null, error: new Error('offline') };
    if (this.one) return { data: hit[0] ?? null, error: null };
    return { data: hit.slice(this.rangeFrom, this.rangeTo + 1), error: null };
  }
}

vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, AppState: { addEventListener: (_e: string, fn: (s: string) => void) => void appState.push(fn) } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => kv.get(k) ?? null,
    setItem: async (k: string, v: string) => void kv.set(k, v),
    removeItem: async (k: string) => void kv.delete(k),
  },
}));
vi.mock('expo-file-system', () => ({
  File: {
    downloadFileAsync: async (_url: string, target: string) => {
      phone.photos.add(target);
    },
  },
}));
vi.mock('./reminders', () => ({ refreshReminder: async () => void calls.reminder++ }));
// Fotoğraf deposu (R2, kendi sunucumuz): aynı bellek içi kovayı kullanır (kullanıcı klasörü: <uid>/<dosya>)
vi.mock('./remotePhotos', () => {
  const key = (name: string) => `${session!.user.id}/${name}`;
  return {
    uploadRemotePhoto: async (name: string) => {
      if (uploadStatus) throw Object.assign(new Error('upload'), { status: uploadStatus });
      calls.uploads.push(key(name));
      bucketFiles.add(key(name));
    },
    downloadRemotePhoto: async (name: string, target: string) => {
      if (!bucketFiles.has(key(name))) return false;
      phone.photos.add(target);
      return true;
    },
    removeRemotePhotos: async (names: string[]) => {
      for (const n of names) bucketFiles.delete(key(n));
      return true;
    },
    removeAllRemotePhotosR2: async () => {
      if (failR2DeleteAll) return false;
      for (const p of [...bucketFiles]) if (p.startsWith(`${session!.user.id}/`)) bucketFiles.delete(p);
      return true;
    },
  };
});
vi.mock('./supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session }, error: authError }), onAuthStateChange: () => {} },
    rpc: async () => ({ data: new Date().toISOString(), error: null }),
    from: (t: 'cups' | 'user_state') => {
      return new Query(t);
    },
    storage: {
      from: () => ({
        upload: async (path: string) => {
          calls.uploads.push(path);
          bucketFiles.add(path);
          return { error: null };
        },
        createSignedUrls: async (paths: string[]) => ({
          data: paths.map((p) => ({ signedUrl: bucketFiles.has(p) ? `https://x/${p}` : null })),
          error: null,
        }),
        remove: async (paths: string[]) => {
          for (const p of paths) bucketFiles.delete(p);
          return { error: null };
        },
        list: async (uid: string) => ({
          data: [...bucketFiles].filter((p) => p.startsWith(`${uid}/`)).map((p) => ({ name: p.split('/')[1] })),
          error: null,
        }),
      }),
    },
  },
}));
vi.mock('./storage', () => ({
  unreadableIds: () => new Set<string>(),
  loadEntriesForSync: async () => {
    if (phone.failRead) throw new Error('read');
    return phone.entries.map((e) => ({ ...e }));
  },
  loadEntries: async () => phone.entries,
  applyRemoteEntries: async (down: CupEntry[], del: string[]) => {
    if (failApply) throw new Error('disk');
    phone.entries = phone.entries.filter((e) => !del.includes(e.id) && !down.some((d) => d.id === e.id)).concat(down);
    return [];
  },
  photoFile: (p: string) => ({ exists: phone.photos.has(p) }),
  photoBytesForUpload: async () => new Uint8Array([1]),
  photoTarget: (p: string) => p,
  preparePhotoThumb: async () => {},
  loadProfile: async () => phone.profile,
  saveProfile: async (p: unknown) => void (phone.profile = p),
  loadMetrics: async () => phone.metrics,
  replaceMetrics: async (m: Record<string, unknown>) => void (phone.metrics = m),
  updateMetrics: async (fn: (m: Record<string, unknown>) => void) => fn(phone.metrics),
  loadSettings: async () => phone.settings,
  updateSettings: async (s: unknown) => void (phone.settings = s),
  loadCounters: async () => phone.counters,
  setCounters: async (c: unknown) => void (phone.counters = c),
  subscribeEntries: (fn: () => void) => {
    entriesChanged.push(fn);
    return () => {};
  },
}));
vi.mock('./onboarding', () => ({ normalizeProfile: (p: unknown) => p }));
vi.mock('./settings', () => ({ normalizeSettings: (s: unknown) => s }));

(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const cup = (id: string, p: Partial<CupEntry> = {}): CupEntry => ({
  id,
  createdAt: '2026-12-01T08:00:00.000Z',
  photoUri: null,
  method: 'filter',
  placeName: null,
  venueKind: 'home',
  notes: [],
  origin: null,
  score: 60,
  parts: { base: 40, effort: 20, depth: 0, discovery: 0, selectivity: 0 },
  palateTypeId: 'pourover_philosopher',
  ...p,
});

let sync: typeof import('./sync');

beforeEach(async () => {
  db.cups = [];
  db.user_state = [];
  bucketFiles.clear();
  kv.clear();
  phone.entries = [];
  phone.photos = new Set();
  uploadStatus = 0;
  phone.profile = { nickname: 'a' };
  phone.metrics = { trialStartedAt: null };
  phone.failRead = false;
  phone.settings = {};
  phone.counters = {};
  entriesChanged = [];
  appState = [];
  failCupsUpdate = false;
  failRowCheck = false;
  calls.reminder = 0;
  calls.uploads = [];
  session = { user: { id: 'u1' } };
  authError = null;
  failCupsUpsert = false;
  failApply = false;
  failStateUpdate = false;
  failR2DeleteAll = false;
  vi.resetModules();
  sync = await import('./sync');
});

const liveCups = () => db.cups.filter((r) => !r.deleted).map((r) => r.id).sort();

describe('eşitleme', () => {
  it('girişsizken hiçbir şey göndermez', async () => {
    session = null;
    phone.entries = [cup('a')];
    expect(await sync.syncNow()).toBe('signedOut');
    expect(db.cups).toHaveLength(0);
  });

  it('oturum internetsiz yenilenemezse (session null + hata) "çıkılmış" değil hata sayılır', async () => {
    session = null;
    authError = new Error('network');
    phone.entries = [cup('a')];
    expect(await sync.syncNow()).toBe('error');
    expect(await sync.hasUnsyncedCups()).toBe(true);
    expect(await sync.wipeRemoteData()).toBe(false);
  });

  it('silme sırasında (pauseSync) eşitleme çalışmaz; yeniden açılınca çalışır', async () => {
    phone.entries = [cup('a')];
    const resume = await sync.pauseSync();
    expect(await sync.syncNow()).toBe('error');
    expect(db.cups).toHaveLength(0);
    resume();
    expect(await sync.syncNow()).toBe('ok');
    expect(liveCups()).toEqual(['a']);
  });

  it('telefondaki fincanlar ve fotoğrafları hesaba gider; sonra gönderilmemiş fincan kalmaz', async () => {
    phone.entries = [cup('a', { photoUri: 'photos/a.jpg' }), cup('b')];
    phone.photos.add('photos/a.jpg');
    expect(await sync.hasUnsyncedCups()).toBe(true);
    expect(await sync.syncNow()).toBe('ok');
    expect(liveCups()).toEqual(['a', 'b']);
    expect(calls.uploads).toEqual(['u1/a.jpg']);
    expect(await sync.hasUnsyncedCups()).toBe(false);
  });

  it('fotoğraf bir kez yüklenir', async () => {
    phone.entries = [cup('a', { photoUri: 'photos/a.jpg' })];
    phone.photos.add('photos/a.jpg');
    await sync.syncNow();
    phone.entries = [cup('a', { photoUri: 'photos/a.jpg', score: 70 })];
    await sync.syncNow();
    expect(calls.uploads).toEqual(['u1/a.jpg']);
  });

  it('fotoğraf sunucusu kapalıyken fincan yine gider; fotoğraf "gitmedi" sayılır ve sonra yüklenir', async () => {
    phone.entries = [cup('a', { photoUri: 'photos/a.jpg' })];
    phone.photos.add('photos/a.jpg');
    uploadStatus = 503;
    expect(await sync.syncNow()).toBe('ok');
    expect(db.cups.map((r) => r.id)).toEqual(['a']);
    expect(await sync.hasUnsyncedCups()).toBe(true);
    uploadStatus = 0;
    await sync.syncNow();
    expect(bucketFiles.has('u1/a.jpg')).toBe(true);
    expect(await sync.hasUnsyncedCups()).toBe(false);
  });

  it('sunucunun kabul etmediği fotoğraf eşitlemeyi ve çıkışı engellemez', async () => {
    phone.entries = [cup('a', { photoUri: 'photos/a.jpg' }), cup('b')];
    phone.photos.add('photos/a.jpg');
    uploadStatus = 415;
    expect(await sync.syncNow()).toBe('ok');
    expect(db.cups).toHaveLength(2);
    expect(await sync.hasUnsyncedCups()).toBe(false);
  });

  it('hesap silme yarıda kalınca (fotoğraflar silindi, kayıt sıfırlandı) fotoğraflar yeniden yüklenir', async () => {
    phone.entries = [cup('a', { photoUri: 'photos/a.jpg' })];
    phone.photos.add('photos/a.jpg');
    await sync.syncNow();
    bucketFiles.clear();
    await sync.resetSyncState();
    await sync.syncNow();
    expect(bucketFiles.has('u1/a.jpg')).toBe(true);
  });

  it('başka cihazda silinip burada düzenlenen fincanın fotoğrafı da geri yüklenir', async () => {
    phone.entries = [cup('a', { photoUri: 'photos/a.jpg' })];
    phone.photos.add('photos/a.jpg');
    await sync.syncNow();
    Object.assign(db.cups[0], { deleted: true, data: {}, updated_at: new Date().toISOString() });
    bucketFiles.clear();
    phone.entries = [cup('a', { photoUri: 'photos/a.jpg', score: 70 })];
    await sync.syncNow();
    expect(bucketFiles.has('u1/a.jpg')).toBe(true);
  });

  it('inen fotoğraf geri yüklenmez', async () => {
    db.cups = [{ id: 'a', data: cup('a', { photoUri: 'photos/a.jpg' }), deleted: false, updated_at: '2026-01-01T00:00:00Z' }];
    bucketFiles.add('u1/a.jpg');
    await sync.syncNow();
    await sync.syncNow();
    expect(calls.uploads).toEqual([]);
  });

  it('düzenlemede fotoğraf değişince hesaptaki eski fotoğraf silinir', async () => {
    phone.entries = [cup('a', { photoUri: 'photos/a.jpg' })];
    phone.photos.add('photos/a.jpg');
    await sync.syncNow();
    expect(bucketFiles.has('u1/a.jpg')).toBe(true);
    phone.entries = [cup('a', { photoUri: 'photos/a-2.jpg' })];
    phone.photos.add('photos/a-2.jpg');
    expect(await sync.syncNow()).toBe('ok');
    expect(bucketFiles.has('u1/a-2.jpg')).toBe(true);
    expect(bucketFiles.has('u1/a.jpg')).toBe(false);
  });

  it('yedekten geri yükleyip sonra giriş yapınca hesaptaki fotoğraflar kaybolmaz, telefona iner', async () => {
    db.cups = [{ id: 'a', data: cup('a', { photoUri: 'photos/a.jpg' }), deleted: false, updated_at: '2026-01-01T00:00:00Z' }];
    bucketFiles.add('u1/a.jpg');
    phone.entries = [cup('a')]; // yedek dosyası fotoğraf taşımaz
    expect(await sync.syncNow()).toBe('ok');
    expect(await sync.syncNow()).toBe('ok');
    expect((db.cups[0].data as CupEntry).photoUri).toBe('photos/a.jpg');
    expect(phone.entries[0].photoUri).toBe('photos/a.jpg');
    expect(phone.photos.has('photos/a.jpg')).toBe(true);
    expect(calls.uploads).toEqual([]);
  });

  it('yedekten sonraki ilk eşitleme yarıda kalırsa da hesaptaki fotoğraf kaybolmaz', async () => {
    db.cups = [{ id: 'a', data: cup('a', { photoUri: 'photos/a.jpg' }), deleted: false, updated_at: '2026-01-01T00:00:00Z' }];
    bucketFiles.add('u1/a.jpg');
    phone.entries = [cup('a', { rating: 4 })]; // yedekteki hali farklı: fincan hesaba da yazılır
    failApply = true;
    expect(await sync.syncNow()).toBe('error');
    failApply = false;
    expect(await sync.syncNow()).toBe('ok');
    expect(await sync.syncNow()).toBe('ok');
    expect(db.cups[0].data).toMatchObject({ photoUri: 'photos/a.jpg', rating: 4 });
    expect(phone.entries[0]).toMatchObject({ photoUri: 'photos/a.jpg', rating: 4 });
    expect(bucketFiles.has('u1/a.jpg')).toBe(true);
  });

  it('yeni cihaz: hesaptaki fincanlar, fotoğraflar ve profil iner', async () => {
    db.cups = [{ id: 'a', data: cup('a', { photoUri: 'photos/a.jpg' }), deleted: false, updated_at: '2026-01-01T00:00:00Z' }];
    db.user_state = [{ user_id: 'u1', profile: { nickname: 'eski' }, metrics: { trialStartedAt: null }, trial_started_at: '2026-11-01T00:00:00.000Z' }];
    bucketFiles.add('u1/a.jpg');
    phone.profile = null;
    expect(await sync.syncNow()).toBe('ok');
    expect(phone.entries.map((e) => e.id)).toEqual(['a']);
    expect(phone.photos.has('photos/a.jpg')).toBe(true);
    expect(phone.profile).toEqual({ nickname: 'eski' });
    expect(phone.metrics.trialStartedAt).toBe('2026-11-01T00:00:00.000Z');
    expect(calls.reminder).toBe(1);
  });

  it('telefonda silinen fincan hesapta "silindi" işaretlenir ve fotoğrafı kalkar', async () => {
    phone.entries = [cup('a', { photoUri: 'photos/a.jpg' }), cup('b')];
    phone.photos.add('photos/a.jpg');
    await sync.syncNow();
    phone.entries = [cup('b')];
    await sync.syncNow();
    expect(liveCups()).toEqual(['b']);
    expect(db.cups.find((r) => r.id === 'a')?.deleted).toBe(true);
    expect(bucketFiles.has('u1/a.jpg')).toBe(false);
  });

  it('gönderimden sonra yarıda kalan eşitlemede gönderilen fincan sonra silinirse geri inmez', async () => {
    phone.entries = [cup('a')];
    failApply = true;
    expect(await sync.syncNow()).toBe('error');
    failApply = false;
    phone.entries = [];
    await sync.syncNow();
    expect(phone.entries).toEqual([]);
    expect(liveCups()).toEqual([]);
  });

  it('Verilerimi sil: fotoğraf sunucusu (R2) silemezse başarı sayılmaz', async () => {
    phone.entries = [cup('a')];
    await sync.syncNow();
    failR2DeleteAll = true;
    expect(await sync.wipeRemoteData()).toBe(false);
  });

  it('Verilerimi sil: hesaptaki profil/ayarlar silinemezse başarı sayılmaz', async () => {
    phone.entries = [cup('a')];
    await sync.syncNow();
    failStateUpdate = true;
    expect(await sync.wipeRemoteData()).toBe(false);
  });

  it('başka cihazda silinen fincan bu telefondan da silinir', async () => {
    phone.entries = [cup('a'), cup('b')];
    await sync.syncNow();
    const row = db.cups.find((r) => r.id === 'a')!;
    Object.assign(row, { deleted: true, data: {}, updated_at: new Date(Date.now() + 1000).toISOString() });
    await sync.syncNow();
    expect(phone.entries.map((e) => e.id)).toEqual(['b']);
  });

  it('telefon boş görünürse (okuma sorunu / yeniden kurulum) hesaptaki fincanlar silinmez, geri iner', async () => {
    phone.entries = [cup('a'), cup('b'), cup('c')];
    await sync.syncNow();
    phone.entries = [];
    await sync.syncNow();
    expect(liveCups()).toEqual(['a', 'b', 'c']);
    expect(phone.entries.map((e) => e.id).sort()).toEqual(['a', 'b', 'c']);
  });

  it('telefon okunamazsa hata döner, hesaba dokunulmaz', async () => {
    phone.entries = [cup('a')];
    await sync.syncNow();
    phone.failRead = true;
    expect(await sync.syncNow()).toBe('error');
    expect(liveCups()).toEqual(['a']);
    expect(await sync.hasUnsyncedCups()).toBe(true);
  });

  it('gönderim başarısızsa hata döner ve fincan "gönderilmedi" sayılır', async () => {
    phone.entries = [cup('a')];
    failCupsUpsert = true;
    expect(await sync.syncNow()).toBe('error');
    expect(await sync.hasUnsyncedCups()).toBe(true);
  });

  it('deneme başlangıcı hesapta ilk yazılan kalır (telefon değişse de sıfırlanmaz)', async () => {
    db.user_state = [{ user_id: 'u1', trial_started_at: '2026-10-01T00:00:00.000Z' }];
    phone.metrics = { trialStartedAt: '2026-12-01T00:00:00.000Z' };
    await sync.syncNow();
    expect(phone.metrics.trialStartedAt).toBe('2026-10-01T00:00:00.000Z');
  });

  it('"Verilerimi sil" hesaptaki fincanları işaretler, fotoğrafları siler, deneme başlangıcını korur', async () => {
    phone.entries = [cup('a', { photoUri: 'photos/a.jpg' })];
    phone.photos.add('photos/a.jpg');
    phone.metrics = { trialStartedAt: '2026-11-01T00:00:00.000Z' };
    await sync.syncNow();
    expect(await sync.wipeRemoteData()).toBe(true);
    expect(liveCups()).toEqual([]);
    expect(bucketFiles.size).toBe(0);
    expect(db.user_state[0].profile).toBeNull();
    expect(db.user_state[0].trial_started_at).toBe('2026-11-01T00:00:00.000Z');
  });

  it('aynı anda gelen eşitleme istekleri tek çalışmada birleşir', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); // ardından kurulan yeniden eşitleme sonraki teste taşmasın
    phone.entries = [cup('a')];
    const [r1, r2] = await Promise.all([sync.syncNow(), sync.syncNow()]);
    expect([r1, r2]).toEqual(['ok', 'ok']);
    expect(liveCups()).toEqual(['a']);
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('yeni cihaz: ayarlar, sayaçlar ve deneme başlangıcı da hesaptan gelir', async () => {
    db.user_state = [{ user_id: 'u1', profile: { nickname: 'eski' }, metrics: { trialStartedAt: '2026-11-01T00:00:00.000Z' }, settings: { hour: 7 }, counters: { a: 3 }, trial_started_at: null }];
    phone.profile = null;
    expect(await sync.syncNow()).toBe('ok');
    expect(phone.settings).toEqual({ hour: 7 });
    expect(phone.counters).toEqual({ a: 3 });
    expect(phone.metrics.trialStartedAt).toBe('2026-11-01T00:00:00.000Z');
  });

  it('telefonda profil varsa hesaptaki eski profil ve ayarlar telefondakini ezmez, telefondaki gider', async () => {
    db.user_state = [{ user_id: 'u1', profile: { nickname: 'eski' }, metrics: { trialStartedAt: null }, settings: { hour: 7 }, counters: { a: 3 } }];
    phone.settings = { hour: 21 };
    phone.counters = { a: 9 };
    expect(await sync.syncNow()).toBe('ok');
    expect(phone.profile).toEqual({ nickname: 'a' });
    expect(phone.settings).toEqual({ hour: 21 });
    expect(db.user_state[0]).toMatchObject({ profile: { nickname: 'a' }, settings: { hour: 21 }, counters: { a: 9 } });
  });

  it('hesapsız başlayıp eski hesabına giren: hesaptaki eski profil ve ayarlar kalır, yeni fincan hesaba gider', async () => {
    const eski = { nickname: 'eski', onboardedAt: '2026-01-01T00:00:00.000Z' };
    db.user_state = [{ user_id: 'u1', profile: eski, metrics: { activeDays: ['2026-01-01'] }, settings: { hour: 7 }, counters: { a: 3 }, trial_started_at: '2026-01-02T00:00:00.000Z' }];
    phone.profile = { nickname: '', onboardedAt: '2026-12-01T00:00:00.000Z' };
    phone.metrics = { trialStartedAt: '2026-12-01T00:00:00.000Z', activeDays: ['2026-12-01'], celebratedBadges: ['ilk'], sharedCupIds: [] };
    phone.settings = { hour: 21 };
    phone.entries = [cup('yeni')];
    expect(await sync.syncNow()).toBe('ok');
    expect(phone.profile).toEqual(eski);
    expect(phone.settings).toEqual({ hour: 7 });
    expect(phone.metrics).toMatchObject({ activeDays: ['2026-01-01', '2026-12-01'], celebratedBadges: ['ilk'], trialStartedAt: '2026-01-02T00:00:00.000Z' });
    expect(db.user_state[0].profile).toEqual(eski);
    expect(liveCups()).toEqual(['yeni']);
    // Sonraki eşitlemede telefondaki değişiklik her zamanki gibi hesaba gider
    phone.settings = { hour: 9 };
    await sync.syncNow();
    expect(db.user_state[0].settings).toEqual({ hour: 9 });
  });

  it('hesapsız başlayıp adsız eski hesabına giren: burada yazılan ad ve açılan hatırlatma kaybolmaz', async () => {
    db.user_state = [{ user_id: 'u1', profile: { nickname: '', onboardedAt: '2026-01-01T00:00:00.000Z' }, metrics: { reminderEnabled: null }, settings: { hour: 7 }, counters: {}, trial_started_at: null }];
    phone.profile = { nickname: 'Yeni', onboardedAt: '2026-12-01T00:00:00.000Z' };
    phone.metrics = { trialStartedAt: null, activeDays: [], celebratedBadges: [], sharedCupIds: [], reminderEnabled: true };
    expect(await sync.syncNow()).toBe('ok');
    expect(phone.profile).toMatchObject({ nickname: 'Yeni', onboardedAt: '2026-01-01T00:00:00.000Z' });
    expect(phone.metrics.reminderEnabled).toBe(true);
    await sync.syncNow();
    expect(db.user_state[0]).toMatchObject({ profile: { nickname: 'Yeni' }, metrics: { reminderEnabled: true } });
  });

  it('eski profil alınırken "yine de çık" denirse ayarlar ve profil silinen telefona yazılmaz', async () => {
    const eski = { nickname: 'eski', onboardedAt: '2026-01-01T00:00:00.000Z' };
    const row = { user_id: 'u1', profile: eski, settings: { hour: 7 }, counters: { a: 3 }, trial_started_at: null };
    // Ölçümler yazılırken çıkış onaylanır
    db.user_state = [Object.defineProperty({ ...row }, 'metrics', { get: () => (sync.abandonSync(), { activeDays: [] }) }) as Row];
    phone.profile = { nickname: '', onboardedAt: '2026-12-01T00:00:00.000Z' };
    phone.settings = { hour: 21 };
    phone.metrics = { trialStartedAt: null, activeDays: [], celebratedBadges: [], sharedCupIds: [] };
    expect(await sync.syncNow()).toBe('error');
    expect(phone.settings).toEqual({ hour: 21 });
    expect(phone.profile).toMatchObject({ nickname: '' });
  });

  it('"Verilerimi sil": fincanlar silinemezse başarı sayılmaz, fotoğraflara dokunulmaz', async () => {
    phone.entries = [cup('a', { photoUri: 'photos/a.jpg' })];
    phone.photos.add('photos/a.jpg');
    await sync.syncNow();
    failCupsUpdate = true;
    expect(await sync.wipeRemoteData()).toBe(false);
    expect(bucketFiles.size).toBe(1);
  });

  it('yazmadan önce hesaptaki satırlar okunamazsa üstüne yazılmaz', async () => {
    phone.entries = [cup('a')];
    await sync.syncNow();
    phone.entries = [cup('a', { note: 'yeni' })];
    failRowCheck = true;
    expect(await sync.syncNow()).toBe('error');
    expect((db.cups[0].data as CupEntry).note ?? null).toBeNull();
    failRowCheck = false;
    expect(await sync.syncNow()).toBe('ok');
    expect((db.cups[0].data as CupEntry).note).toBe('yeni');
  });

  it('eşitleme sürerken eklenen fincan, bitince kendiliğinden gider', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      phone.entries = [cup('a')];
      const first = sync.syncNow();
      void sync.syncNow(); // sürerken gelen istek
      await first;
      phone.entries = [cup('a'), cup('b')];
      await vi.advanceTimersByTimeAsync(1000);
      expect(liveCups()).toEqual(['a', 'b']);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('otomatik eşitleme: fincan değişince ve uygulama arkaya geçince gider; dinleyiciler bir kez kurulur', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      sync.startAutoSync();
      sync.startAutoSync();
      expect([entriesChanged.length, appState.length]).toEqual([1, 1]);
      await vi.advanceTimersByTimeAsync(0);
      phone.entries = [cup('a')];
      entriesChanged[0]();
      await vi.advanceTimersByTimeAsync(3000);
      expect(liveCups()).toEqual(['a']);
      phone.entries = [cup('a'), cup('b')];
      appState[0]('background'); // beklemeden: uygulama birazdan durdurulabilir
      await vi.advanceTimersByTimeAsync(0);
      expect(liveCups()).toEqual(['a', 'b']);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });
});
