// Anlık güncelleme imzası (Expo Updates kod imzalama, rsa-v1_5-sha256, keyid "main").
// `updates` dalındaki her <kanal>/<runtime>/<platform>/manifest.json için yanına manifest.sig (base64) yazar.
// Sunucu (updates-server/worker.js) telefona manifesti aynen ve `expo-signature` başlığıyla verir; telefon
// uygulamadaki sertifikayla (certs/certificate.pem) doğrular. İmzası tutmayan güncelleme kurulmaz.
//
// Kullanım: UPDATES_SIGNING_KEY="<PEM özel anahtar>" node scripts/signManifests.mjs <updates klasörü>
import { X509Certificate, createPublicKey, createSign } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function signBody(body, privateKeyPem) {
  const s = createSign('RSA-SHA256');
  s.update(body, 'utf8');
  s.end();
  return s.sign(privateKeyPem, 'base64');
}

/** Özel anahtar uygulamadaki sertifikanın anahtarı mı? Değilse hiçbir telefon güncellemeyi kurmaz. */
export function keyMatches(privateKeyPem, certPem) {
  return createPublicKey(privateKeyPem).equals(new X509Certificate(certPem).publicKey);
}

function* manifests(dir, depth = 0) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (depth < 3) yield* manifests(p, depth + 1);
    } else if (name === 'manifest.json' && depth === 3) yield p;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = process.argv[2];
  const key = process.env.UPDATES_SIGNING_KEY;
  if (!root || !existsSync(root)) throw new Error('updates klasörü gerekli');
  if (!key) {
    // İmzasız yayın kurulu (imzalı) derlemelere zaten gitmez; eski imza dosyası yeni manifestin yanında kalmasın diye durur
    console.log('::error::UPDATES_SIGNING_KEY yok: yayın durduruldu (imzalı derlemeler imzasız güncellemeyi kurmaz).');
    process.exit(1);
  }
  if (!keyMatches(key, readFileSync(new URL('../certs/certificate.pem', import.meta.url), 'utf8'))) {
    console.log('::error::UPDATES_SIGNING_KEY uygulamadaki sertifikayla (certs/certificate.pem) eşleşmiyor: yayın durduruldu.');
    process.exit(1);
  }
  let n = 0;
  for (const m of manifests(root)) {
    writeFileSync(m.replace(/manifest\.json$/, 'manifest.sig'), signBody(readFileSync(m, 'utf8'), key));
    n++;
  }
  console.log(`${n} manifest imzalandı`);
}
