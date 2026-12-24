// Kendi anlık güncelleme sunucumuz için paket hazırlama (Expo Updates protokolü, v1).
// `npx expo export` çıktısından (dist/metadata.json) her platform için bir manifest üretir ve
// dosyaları <çıktı>/assets/<anahtar>.<uzantı> olarak kopyalar. Sunucu (updates-server/worker.js)
// manifesti okuyup telefona verir; dosyalar doğrudan GitHub'dan (raw.githubusercontent.com) iner.
//
// Kullanım: node scripts/updateManifest.mjs <dist> <çıktı klasörü> <kanal> <runtimeVersion> <dosya tabanı URL> [expoConfig.json]
//          node scripts/updateManifest.mjs prune <klasör>     (kullanılmayan dosyaları siler)
//          node scripts/updateManifest.mjs rollback <klasör> [kanal] [tekrar]  (bir önceki güncellemeye döner; kanal yoksa hepsi;
//          zaten geri alınmışsa durur, "tekrar" ile geri alınanı yeniden yayınlar)
import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
  json: 'application/json', xml: 'application/xml', tflite: 'application/octet-stream',
};

/** Telefonun doğruladığı özet: sha256, base64url, dolgusuz. */
export function sha256Base64Url(buf) {
  return createHash('sha256').update(buf).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const md5Hex = (buf) => createHash('md5').update(buf).digest('hex');

/** Dosya adları güvenli mi (telefon, anahtar + uzantıyı dosya adı olarak kullanır). */
export const safeName = (s) => /^[A-Za-z0-9._-]+$/.test(s);

/**
 * Tek platform için manifest. `readFile(path)` dist içindeki dosyayı döner.
 * Dönen `files`: [{ src, name }] (kopyalanacak dosyalar, ad = assets/ altındaki ad).
 */
export function buildPlatformManifest({ platformMeta, readFile, runtimeVersion, baseUrl, expoClient, id = randomUUID(), createdAt = new Date().toISOString() }) {
  const files = [];
  const entry = (path, ext, contentType) => {
    const buf = readFile(path);
    const key = md5Hex(buf);
    const fileExtension = `.${ext}`;
    if (!safeName(key) || !safeName(fileExtension)) throw new Error(`güvensiz dosya adı: ${path}`);
    const name = `${key}${fileExtension}`;
    files.push({ src: path, name });
    return { hash: sha256Base64Url(buf), key, contentType, fileExtension, url: `${baseUrl}/assets/${name}` };
  };
  const launchAsset = entry(platformMeta.bundle, 'bundle', 'application/javascript');
  const assets = platformMeta.assets.map((a) => entry(a.path, a.ext, MIME[a.ext] ?? 'application/octet-stream'));
  const manifest = {
    id,
    createdAt,
    runtimeVersion,
    launchAsset,
    assets,
    metadata: {},
    extra: expoClient ? { expoClient } : {},
  };
  return { manifest, files };
}

/** Klasördeki tüm manifest dosyaları (manifest.json ve bir önceki: manifest.prev.json). */
export function listManifests(dir) {
  const out = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      if (n === 'assets' || n === '.git') continue;
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (n === 'manifest.json' || n === 'manifest.prev.json') out.push(p);
    }
  };
  if (existsSync(dir)) walk(dir);
  return out;
}

/** Hiçbir manifestin (şimdiki ya da bir önceki) kullanmadığı dosyaları siler; depo büyümesin. */
export function pruneAssets(dir) {
  const used = new Set();
  for (const m of listManifests(dir)) {
    const j = JSON.parse(readFileSync(m, 'utf8'));
    for (const a of [j.launchAsset, ...(j.assets ?? [])]) used.add(basename(new URL(a.url).pathname));
  }
  const assetsDir = join(dir, 'assets');
  let removed = 0;
  if (existsSync(assetsDir)) for (const f of readdirSync(assetsDir)) if (!used.has(f)) { rmSync(join(assetsDir, f)); removed += 1; }
  return { kept: used.size, removed };
}

/** İki manifest aynı içeriği mi veriyor (kimlik ve tarih dışında)? */
export function sameContent(a, b) {
  const files = (m) => JSON.stringify([m.launchAsset?.hash, (m.assets ?? []).map((x) => x.hash)]);
  return !!a.launchAsset?.hash && files(a) === files(b);
}

/**
 * Yeni manifesti yazar, yayındakini "önceki" yapar. Aynı içerik ikinci kez yayınlanıyorsa (iş akışı yeniden
 * çalıştırıldı) "önceki" değişmez: geri alma aynı içeriğe değil, gerçekten önceki güncellemeye dönsün.
 */
export function writeManifest(dir, manifest) {
  mkdirSync(dir, { recursive: true });
  const cur = join(dir, 'manifest.json');
  if (existsSync(cur) && !sameContent(JSON.parse(readFileSync(cur, 'utf8')), manifest)) renameSync(cur, join(dir, 'manifest.prev.json'));
  writeFileSync(cur, JSON.stringify(manifest));
}

/**
 * Geri alma: her platformda bir önceki güncellemeyi (manifest.prev.json) yeniden yayınlar. Telefonlar yalnız
 * daha yeni güncellemeyi kurduğu için yeni kimlik ve tarih alır; bozuk olan "önceki" olur ve
 * `rolledBack` ile işaretlenir: ikinci kez çalıştırmak onu yanlışlıkla geri getirmez, `again` gerekir.
 * Dosyalar zaten duruyor (prune her iki manifestin dosyalarını korur). Dönen: geri alınan manifest yolları.
 */
export function rollback(dir, { id = randomUUID, now = () => new Date().toISOString(), channel, skipped = [], again = false } = {}) {
  const done = [];
  // Kanal verilirse yalnız o kanal geri alınır (ör. preview); mağaza kanalı (production) etkilenmez
  if (channel !== undefined && !safeName(channel)) throw new Error('kanal geçersiz');
  // Yalnız SON yayın geri alınır (aynı anda yayınlanan platformlar). Eski uygulama sürümlerinin güncellemesi
  // sağlam olabilir; hepsini geri almak onlara eski hatalı güncellemeyi yeniden gönderiyordu.
  const all = listManifests(channel ? join(dir, channel) : dir).filter((p) => p.endsWith('manifest.json'));
  const at = (p) => Date.parse(JSON.parse(readFileSync(p, 'utf8')).createdAt) || 0;
  const newest = Math.max(0, ...all.map(at));
  for (const cur of all) {
    if (newest - at(cur) > 2 * 60_000) continue;
    const prevPath = cur.replace(/manifest\.json$/, 'manifest.prev.json');
    if (!existsSync(prevPath)) {
      // Yeni uygulama sürümünün ilk yayını: dönecek önceki hali yok. Sessiz geçilmez, yoksa "geri alındı" sanılır.
      skipped.push(cur);
      continue;
    }
    const bad = readFileSync(cur, 'utf8');
    const { rolledBack, ...prev } = JSON.parse(readFileSync(prevPath, 'utf8'));
    if (rolledBack && !again) throw new Error('Bu yayın zaten geri alındı; telefonlara ulaşması birkaç dakika sürebilir. Geri alınanı yeniden yayınlamak için "tekrar" seçin.');
    writeFileSync(cur, JSON.stringify({ ...prev, id: id(), createdAt: now() }));
    writeFileSync(prevPath, again ? bad : JSON.stringify({ ...JSON.parse(bad), rolledBack: true }));
    done.push(cur);
  }
  return done;
}

function main() {
  if (process.argv[2] === 'rollback') {
    const skipped = [];
    const r = rollback(process.argv[3], { channel: process.argv[4] || undefined, skipped, again: process.argv[5] === 'tekrar' });
    for (const m of skipped) console.log(`::warning::GERİ ALINAMADI (önceki güncellemesi yok, son yayın hâlâ yayında): ${m}`);
    for (const m of r) console.log(`geri alındı: ${m}`);
    if (!r.length) {
      console.error('Geri alınacak önceki güncelleme yok.');
      process.exit(1);
    }
    return;
  }
  if (process.argv[2] === 'prune') {
    const r = pruneAssets(process.argv[3]);
    console.log(`kullanılan ${r.kept} dosya, silinen ${r.removed}`);
    return;
  }
  const [dist, out, channel, runtimeVersion, baseUrl, expoConfigPath] = process.argv.slice(2);
  if (!dist || !out || !channel || !runtimeVersion || !baseUrl) {
    console.error('Kullanım: node scripts/updateManifest.mjs <dist> <çıktı> <kanal> <runtimeVersion> <dosya tabanı URL> [expoConfig.json]');
    process.exit(2);
  }
  if (!safeName(channel) || !safeName(runtimeVersion)) throw new Error('kanal ya da runtimeVersion geçersiz');
  const meta = JSON.parse(readFileSync(join(dist, 'metadata.json'), 'utf8'));
  const expoClient = expoConfigPath && existsSync(expoConfigPath) ? JSON.parse(readFileSync(expoConfigPath, 'utf8')) : undefined;
  mkdirSync(join(out, 'assets'), { recursive: true });
  for (const platform of ['ios', 'android']) {
    const platformMeta = meta.fileMetadata?.[platform];
    if (!platformMeta) continue;
    const { manifest, files } = buildPlatformManifest({
      platformMeta,
      readFile: (p) => readFileSync(join(dist, p)),
      runtimeVersion,
      baseUrl,
      expoClient,
    });
    for (const f of files) copyFileSync(join(dist, f.src), join(out, 'assets', f.name));
    const dir = join(out, channel, runtimeVersion, platform);
    // Bir önceki güncelleme saklanır: geri alınabilsin, indirme ortasındaki telefonların dosyaları silinmesin
    writeManifest(dir, manifest);
    console.log(`${platform}: ${manifest.id} · ${files.length} dosya`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
