import { beforeEach, describe, expect, it } from 'vitest';
import { handlePhotos, MAX_PHOTO_BYTES, MAX_USER_BYTES } from './photos.js';

// R2 kovası (bellek içi) ve Supabase (oturum doğrulama + eski depo) taklitleri
const UID_A = '11111111-1111-1111-1111-111111111111';
const UID_B = '22222222-2222-2222-2222-222222222222';
const TOKENS = { 'token-aaaaaaaaaaaaaaaaaaaa': UID_A, 'token-bbbbbbbbbbbbbbbbbbbb': UID_B };
const jpeg = (n = 10) => {
  const b = new Uint8Array(n);
  b.set([0xff, 0xd8, 0xff]);
  return b.buffer;
};

let store;
let supabaseFiles;
let calls;
const bucket = {
  put: async (k, v) => void store.set(k, v),
  get: async (k) => (store.has(k) ? { body: store.get(k) } : null),
  delete: async (ks) => [].concat(ks).forEach((k) => store.delete(k)),
  list: async ({ prefix }) => ({ objects: [...store.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })), truncated: false }),
};
const env = () => ({ PHOTOS: bucket, SUPABASE_URL: 'https://sb.example', SUPABASE_ANON_KEY: 'anon' });
const fakeFetch = async (url, init) => {
  calls.push(url);
  const token = (init?.headers?.authorization ?? '').replace('Bearer ', '');
  if (url.endsWith('/auth/v1/user')) {
    return TOKENS[token] ? new Response(JSON.stringify({ id: TOKENS[token] })) : new Response('{}', { status: 401 });
  }
  const m = /\/storage\/v1\/object\/authenticated\/photos\/(.+)$/.exec(url);
  if (m) {
    // Supabase kuralı gibi: yalnız kendi klasörü
    if (!m[1].startsWith(`${TOKENS[token]}/`) || !supabaseFiles.has(m[1])) return new Response('', { status: 400 });
    return new Response(supabaseFiles.get(m[1]));
  }
  return new Response('', { status: 404 });
};
const req = (method, path, { token = 'token-aaaaaaaaaaaaaaaaaaaa', body } = {}) =>
  new Request(`https://u.example${path}`, {
    method,
    headers: token ? { authorization: `Bearer ${token}`, ...(body instanceof ArrayBuffer ? { 'content-length': String(body.byteLength) } : {}) } : {},
    body,
  });
const call = (r) => handlePhotos(r, env(), fakeFetch);

beforeEach(() => {
  store = new Map();
  supabaseFiles = new Map();
  calls = [];
});

describe('fotoğraf deposu', () => {
  it('oturum anahtarı yoksa ya da geçersizse 401', async () => {
    expect((await call(req('GET', '/photos/a.jpg', { token: null }))).status).toBe(401);
    expect((await call(req('GET', '/photos/a.jpg', { token: 'token-xxxxxxxxxxxxxxxxxxxx' }))).status).toBe(401);
  });

  it('yüklenen fotoğraf kullanıcının kendi klasörüne gider ve geri okunur', async () => {
    expect((await call(req('PUT', '/photos/c1.jpg', { body: jpeg() }))).status).toBe(200);
    expect(store.has(`${UID_A}/c1.jpg`)).toBe(true);
    const res = await call(req('GET', '/photos/c1.jpg'));
    expect(res.status).toBe(200);
    expect((await res.arrayBuffer()).byteLength).toBe(10);
  });

  it('başka kullanıcı aynı adla başkasının fotoğrafına ulaşamaz', async () => {
    await call(req('PUT', '/photos/c1.jpg', { body: jpeg() }));
    expect((await call(req('GET', '/photos/c1.jpg', { token: 'token-bbbbbbbbbbbbbbbbbbbb' }))).status).toBe(404);
  });

  it('geçersiz ad (alt klasör, "..", uzantı) reddedilir', async () => {
    for (const p of ['/photos/../x.jpg', '/photos/a/b.jpg', '/photos/a.png', '/photos/.jpg']) {
      expect((await call(req('GET', p))).status).toBe(400);
    }
  });

  it('JPEG olmayan ya da 5 MB üstü yükleme reddedilir', async () => {
    expect((await call(req('PUT', '/photos/x.jpg', { body: new Uint8Array([1, 2, 3, 4]).buffer }))).status).toBe(415);
    expect((await call(req('PUT', '/photos/x.jpg', { body: jpeg(MAX_PHOTO_BYTES + 1) }))).status).toBe(413);
    expect(store.size).toBe(0);
  });

  it('olmayan fotoğraf: 404', async () => {
    expect((await call(req('GET', '/photos/none.jpg'))).status).toBe(404);
  });

  it('seçili silme ve hepsini silme yalnız kendi klasöründe çalışır', async () => {
    store.set(`${UID_A}/a.jpg`, jpeg());
    store.set(`${UID_A}/b.jpg`, jpeg());
    store.set(`${UID_B}/a.jpg`, jpeg());
    const del = new Request('https://u.example/photos/delete', {
      method: 'POST',
      headers: { authorization: 'Bearer token-aaaaaaaaaaaaaaaaaaaa' },
      body: JSON.stringify({ names: ['a.jpg'] }),
    });
    expect((await call(del)).status).toBe(200);
    expect([...store.keys()].sort()).toEqual([`${UID_A}/b.jpg`, `${UID_B}/a.jpg`]);
    expect((await call(req('POST', '/photos/delete-all'))).status).toBe(200);
    expect([...store.keys()]).toEqual([`${UID_B}/a.jpg`]);
  });

  it('silmede geçersiz ad listesi reddedilir', async () => {
    const bad = new Request('https://u.example/photos/delete', {
      method: 'POST',
      headers: { authorization: 'Bearer token-aaaaaaaaaaaaaaaaaaaa' },
      body: JSON.stringify({ names: ['../x.jpg'] }),
    });
    expect((await call(bad)).status).toBe(400);
  });

  it('kova bağlı değilse 503 (yanlış ayarda sessizce veri kaybolmasın)', async () => {
    expect((await handlePhotos(req('GET', '/photos/a.jpg'), {}, fakeFetch)).status).toBe(503);
  });

  it('hesabın alanı dolunca yükleme 429; fotoğraf silinince yeniden yüklenir; başkası etkilenmez', async () => {
    const wipe = () => call(req('POST', '/photos/delete-all'));
    await wipe(); // önceki testlerin alan hesabı kalmasın
    let full = true;
    const big = { ...bucket, list: async ({ prefix }) => ({ objects: full && prefix.startsWith(UID_A) ? [{ key: `${UID_A}/x.jpg`, size: MAX_USER_BYTES }] : [], truncated: false }) };
    const put = (token) => handlePhotos(req('PUT', '/photos/n.jpg', { token, body: jpeg() }), { ...env(), PHOTOS: big }, fakeFetch);
    expect((await put('token-aaaaaaaaaaaaaaaaaaaa')).status).toBe(429);
    expect((await put('token-bbbbbbbbbbbbbbbbbbbb')).status).toBe(200);
    full = false;
    await call(req('POST', '/photos/delete', { body: JSON.stringify({ names: ['x.jpg'] }) }));
    expect((await put('token-aaaaaaaaaaaaaaaaaaaa')).status).toBe(200);
  });
});
