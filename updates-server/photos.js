// Fotoğraf deposu (Cloudflare R2): uygulama fincan fotoğraflarını buraya yükler/indirir.
// Her istek kullanıcının Supabase oturum anahtarıyla gelir; sunucu anahtarı Supabase'e doğrulatır ve yalnız
// o kullanıcının klasörüne (`<kullanıcı-kimliği>/<dosya>.jpg`) erişim verir. Kova herkese kapalıdır.
//
// Uçlar (hepsi `Authorization: Bearer <supabase access token>` ister):
//   PUT    /photos/<dosya>.jpg   gövde: JPEG (en fazla 5 MB)
//   GET    /photos/<dosya>.jpg
//   POST   /photos/delete        gövde: {"names": ["a.jpg", ...]} (en fazla 1000)
//   POST   /photos/delete-all    kullanıcının bütün fotoğrafları (hesap silme / "Verilerimi sil")

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const NAME = /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,99}\.jpg$/;

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Supabase oturum anahtarından kullanıcı kimliği (geçersizse null). Aynı anahtar 60 sn önbellekte tutulur. */
const authCache = new Map();
export async function userIdFor(request, env, fetchImpl = fetch) {
  const h = request.headers.get('authorization') ?? '';
  const m = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(h);
  if (!m) return null;
  const token = m[1];
  const hit = authCache.get(token);
  if (hit && hit.until > Date.now()) return hit.uid;
  const res = await fetchImpl(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const user = await res.json().catch(() => null);
  const uid = typeof user?.id === 'string' && /^[0-9a-f-]{36}$/.test(user.id) ? user.id : null;
  if (uid) {
    if (authCache.size > 500) authCache.clear();
    authCache.set(token, { uid, until: Date.now() + 60_000 });
  }
  return uid;
}

const isJpeg = (b) => b.byteLength > 3 && new Uint8Array(b, 0, 3).every((v, i) => v === [0xff, 0xd8, 0xff][i]);

async function deleteAll(bucket, prefix) {
  let cursor;
  for (let round = 0; round < 100; round++) {
    const page = await bucket.list({ prefix, cursor, limit: 1000 });
    const keys = page.objects.map((o) => o.key);
    if (keys.length) await bucket.delete(keys);
    if (!page.truncated) return true;
    cursor = page.cursor;
  }
  return false;
}

/** Bir hesabın toplam fotoğraf alanı (720 px kopyalarla ~10 bin fotoğraf). Doluysa yeni yükleme reddedilir. */
export const MAX_USER_BYTES = 1024 * 1024 * 1024;
const usage = new Map(); // uid → { bytes, until }: her yüklemede bütün klasör sayılmasın
async function userBytes(bucket, uid) {
  const hit = usage.get(uid);
  if (hit && hit.until > Date.now()) return hit;
  let bytes = 0;
  let cursor;
  for (let round = 0; round < 50; round++) {
    const page = await bucket.list({ prefix: `${uid}/`, cursor, limit: 1000 });
    for (const o of page.objects) bytes += o.size ?? 0;
    if (!page.truncated || bytes >= MAX_USER_BYTES) break;
    cursor = page.cursor;
  }
  if (usage.size > 500) usage.clear();
  const fresh = { bytes, until: Date.now() + 10 * 60_000 };
  usage.set(uid, fresh);
  return fresh;
}

export async function handlePhotos(request, env, fetchImpl = fetch) {
  const bucket = env.PHOTOS;
  if (!bucket || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return json(503, { error: 'not configured' });
  const uid = await userIdFor(request, env, fetchImpl);
  if (!uid) return json(401, { error: 'unauthorized' });
  const path = new URL(request.url).pathname.replace(/^\/photos\/?/, '');

  if (request.method === 'POST' && path === 'delete-all') {
    usage.delete(uid);
    return (await deleteAll(bucket, `${uid}/`)) ? json(200, { ok: true }) : json(500, { error: 'too many' });
  }
  if (request.method === 'POST' && path === 'delete') {
    const body = await request.json().catch(() => null);
    const names = Array.isArray(body?.names) ? body.names : null;
    if (!names || names.length > 1000 || !names.every((n) => typeof n === 'string' && NAME.test(n))) {
      return json(400, { error: 'bad names' });
    }
    usage.delete(uid);
    if (names.length) await bucket.delete(names.map((n) => `${uid}/${n}`));
    return json(200, { ok: true });
  }

  if (!NAME.test(path)) return json(400, { error: 'bad name' });
  const key = `${uid}/${path}`;

  if (request.method === 'PUT') {
    const len = Number(request.headers.get('content-length') ?? '0');
    if (len > MAX_PHOTO_BYTES) return json(413, { error: 'too large' });
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_PHOTO_BYTES) return json(413, { error: 'too large' });
    if (!isJpeg(bytes)) return json(415, { error: 'jpeg only' });
    const used = await userBytes(bucket, uid);
    if (used.bytes + bytes.byteLength > MAX_USER_BYTES) return json(429, { error: 'storage full' });
    await bucket.put(key, bytes, { httpMetadata: { contentType: 'image/jpeg' } });
    used.bytes += bytes.byteLength;
    return json(200, { ok: true });
  }

  if (request.method === 'GET') {
    const obj = await bucket.get(key);
    if (!obj) return json(404, { error: 'not found' });
    return new Response(obj.body, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, no-store' } });
  }

  return json(405, { error: 'method' });
}
