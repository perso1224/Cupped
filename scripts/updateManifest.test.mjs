import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildPlatformManifest, md5Hex, safeName, sha256Base64Url } from './updateManifest.mjs';

const files = { 'b.hbc': Buffer.from('bundle'), 'assets/x': Buffer.from('png-bytes') };
const build = () =>
  buildPlatformManifest({
    platformMeta: { bundle: 'b.hbc', assets: [{ path: 'assets/x', ext: 'png' }] },
    readFile: (p) => files[p],
    runtimeVersion: '1.0.0',
    baseUrl: 'https://raw.example/updates',
    expoClient: { name: 'Cupped' },
    id: '11111111-1111-4111-8111-111111111111',
    createdAt: '2026-11-24T00:00:00.000Z',
  });

describe('güncelleme manifesti', () => {
  it('özet telefonun beklediği biçimde (sha256, base64url, dolgusuz)', () => {
    const h = sha256Base64Url(Buffer.from('bundle'));
    const ref = createHash('sha256').update('bundle').digest('base64url');
    expect(h).toBe(ref);
    expect(h).not.toMatch(/[+/=]/);
  });
  it('paket ve dosyalar anahtar + uzantıyla adreslenir', () => {
    const { manifest, files: out } = build();
    expect(manifest.runtimeVersion).toBe('1.0.0');
    expect(manifest.launchAsset).toMatchObject({
      key: md5Hex(files['b.hbc']),
      fileExtension: '.bundle',
      contentType: 'application/javascript',
      url: `https://raw.example/updates/assets/${md5Hex(files['b.hbc'])}.bundle`,
    });
    expect(manifest.assets[0]).toMatchObject({ contentType: 'image/png', fileExtension: '.png' });
    expect(out.map((f) => f.name)).toEqual([`${md5Hex(files['b.hbc'])}.bundle`, `${md5Hex(files['assets/x'])}.png`]);
    expect(manifest.extra.expoClient.name).toBe('Cupped');
    for (const a of [manifest.launchAsset, ...manifest.assets]) expect(safeName(a.key + a.fileExtension)).toBe(true);
  });
  it('güvensiz ad reddedilir', () => {
    expect(safeName('../x')).toBe(false);
    expect(safeName('a/b')).toBe(false);
  });
});

describe('eski dosyaların temizliği', () => {
  it('şimdiki ve bir önceki manifestin dosyaları kalır, gerisi silinir', async () => {
    const { mkdtempSync, mkdirSync, writeFileSync, existsSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const { pruneAssets } = await import('./updateManifest.mjs');
    const d = mkdtempSync(join(tmpdir(), 'upd-'));
    mkdirSync(join(d, 'assets'));
    for (const f of ['a.bundle', 'b.png', 'old.bundle']) writeFileSync(join(d, 'assets', f), 'x');
    const m = (files) => JSON.stringify({ launchAsset: { url: `https://r/assets/${files[0]}` }, assets: files.slice(1).map((f) => ({ url: `https://r/assets/${f}` })) });
    mkdirSync(join(d, 'preview/1.0.0/ios'), { recursive: true });
    writeFileSync(join(d, 'preview/1.0.0/ios/manifest.json'), m(['a.bundle', 'b.png']));
    writeFileSync(join(d, 'preview/1.0.0/ios/manifest.prev.json'), m(['b.png']));
    expect(pruneAssets(d)).toEqual({ kept: 2, removed: 1 });
    expect(existsSync(join(d, 'assets/old.bundle'))).toBe(false);
    expect(existsSync(join(d, 'assets/a.bundle'))).toBe(true);
  });
});

describe('geri alma', () => {
  it('önceki güncelleme yeni kimlik ve tarihle yeniden yayınlanır; bozuk olan önceki olur', async () => {
    const { mkdtempSync, mkdirSync, writeFileSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const { rollback } = await import('./updateManifest.mjs');
    const d = mkdtempSync(join(tmpdir(), 'upd-'));
    const dir = join(d, 'preview/abc/android');
    mkdirSync(dir, { recursive: true });
    mkdirSync(join(d, 'preview/abc/ios'), { recursive: true });
    const good = { id: 'iyi', createdAt: '2026-12-01T00:00:00.000Z', launchAsset: { url: 'https://r/assets/g.bundle' } };
    const bad = { id: 'bozuk', createdAt: '2026-12-02T00:00:00.000Z', launchAsset: { url: 'https://r/assets/b.bundle' } };
    writeFileSync(join(dir, 'manifest.prev.json'), JSON.stringify(good));
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(bad));
    // Önceki sürümü olmayan platform (ilk yayın) dokunulmadan kalır
    writeFileSync(join(d, 'preview/abc/ios/manifest.json'), JSON.stringify(bad));
    const skipped = [];
    const done = rollback(d, { skipped, id: () => 'yeni', now: () => '2026-12-03T00:00:00.000Z' });
    expect(done).toEqual([join(dir, 'manifest.json')]);
    expect(skipped).toEqual([join(d, 'preview/abc/ios/manifest.json')]);
    const cur = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    expect(cur).toEqual({ ...good, id: 'yeni', createdAt: '2026-12-03T00:00:00.000Z' });
    expect(JSON.parse(readFileSync(join(dir, 'manifest.prev.json'), 'utf8')).id).toBe('bozuk');
    expect(JSON.parse(readFileSync(join(d, 'preview/abc/ios/manifest.json'), 'utf8')).id).toBe('bozuk');
  });

  it('yalnız son yayını geri alır: eski uygulama sürümünün sağlam güncellemesine dokunmaz', async () => {
    const { mkdtempSync, mkdirSync, writeFileSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const { rollback } = await import('./updateManifest.mjs');
    const d = mkdtempSync(join(tmpdir(), 'upd-'));
    const m = (id, createdAt) => JSON.stringify({ id, createdAt, launchAsset: { url: `https://r/assets/${id}.bundle` } });
    const v1 = join(d, 'production/v1/ios');
    const v2 = join(d, 'production/v2/ios');
    for (const x of [v1, v2]) mkdirSync(x, { recursive: true });
    writeFileSync(join(v1, 'manifest.prev.json'), m('v1-bozuk', '2026-12-01T00:00:00.000Z'));
    writeFileSync(join(v1, 'manifest.json'), m('v1-saglam', '2026-12-02T00:00:00.000Z'));
    writeFileSync(join(v2, 'manifest.prev.json'), m('v2-saglam', '2026-12-03T00:00:00.000Z'));
    writeFileSync(join(v2, 'manifest.json'), m('v2-bozuk', '2026-12-04T00:00:00.000Z'));
    expect(rollback(d, { channel: 'production' })).toEqual([join(v2, 'manifest.json')]);
    expect(JSON.parse(readFileSync(join(v1, 'manifest.json'), 'utf8')).id).toBe('v1-saglam');
  });

  it('kanal verilince yalnız o kanalı geri alır (mağaza kanalı etkilenmez)', async () => {
    const { mkdtempSync, mkdirSync, writeFileSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const { rollback } = await import('./updateManifest.mjs');
    const d = mkdtempSync(join(tmpdir(), 'upd-'));
    const good = { id: 'iyi', createdAt: '2026-12-01T00:00:00.000Z', launchAsset: { url: 'https://r/assets/g.bundle' } };
    const bad = { id: 'bozuk', createdAt: '2026-12-02T00:00:00.000Z', launchAsset: { url: 'https://r/assets/b.bundle' } };
    for (const ch of ['preview', 'production']) {
      const dir = join(d, ch, 'abc/ios');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'manifest.prev.json'), JSON.stringify(good));
      writeFileSync(join(dir, 'manifest.json'), JSON.stringify(bad));
    }
    const done = rollback(d, { channel: 'preview', id: () => 'yeni', now: () => '2026-12-03T00:00:00.000Z' });
    expect(done).toEqual([join(d, 'preview/abc/ios/manifest.json')]);
    expect(JSON.parse(readFileSync(join(d, 'production/abc/ios/manifest.json'), 'utf8')).id).toBe('bozuk');
    expect(() => rollback(d, { channel: '../x' })).toThrow();
  });

  const setup = async () => {
    const { mkdtempSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const { rollback, writeManifest } = await import('./updateManifest.mjs');
    const d = mkdtempSync(join(tmpdir(), 'upd-'));
    const dir = join(d, 'preview/abc/ios');
    let t = Date.parse('2026-12-01T00:00:00.000Z');
    const now = () => new Date((t += 3_600_000)).toISOString();
    return {
      publish: (h) => writeManifest(dir, { id: `${h}-${t}`, createdAt: now(), launchAsset: { hash: h, url: `https://r/assets/${h}.bundle` }, assets: [] }),
      back: (again) => rollback(d, { channel: 'preview', now, again }),
      live: () => JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')),
    };
  };

  it('aynı paket iki kez yayınlanınca geri alma yine önceki sağlam güncellemeye döner', async () => {
    const s = await setup();
    s.publish('iyi');
    s.publish('bozuk');
    s.publish('bozuk');
    s.back();
    expect(s.live().launchAsset.hash).toBe('iyi');
  });

  it('ikinci geri alma bozuk güncellemeyi geri getirmez; yalnız açıkça istenince', async () => {
    const s = await setup();
    s.publish('iyi');
    s.publish('bozuk');
    s.back();
    expect(() => s.back()).toThrow('zaten geri alındı');
    expect(s.live().launchAsset.hash).toBe('iyi');
    s.back(true);
    expect(s.live().launchAsset.hash).toBe('bozuk');
    expect(s.live().rolledBack).toBeUndefined();
    s.back();
    expect(s.live().launchAsset.hash).toBe('iyi');
    s.publish('yeni');
    s.back();
    expect(s.live().launchAsset.hash).toBe('iyi');
  });
});

describe('imza anahtarı', () => {
  it('uygulamadaki sertifikaya ait olmayan anahtar reddedilir', async () => {
    const { generateKeyPairSync } = await import('node:crypto');
    const { readFileSync } = await import('node:fs');
    const { keyMatches } = await import('./signManifests.mjs');
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    expect(keyMatches(privateKey.export({ type: 'pkcs8', format: 'pem' }), readFileSync('certs/certificate.pem', 'utf8'))).toBe(false);
  });
});
