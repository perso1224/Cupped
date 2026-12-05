// TestFlight dış test: son sürümü dış gruba ekler, "Ne test edilmeli" metnini yazar, Apple beta incelemesine gönderir.
// App Store Connect sitesi genel hata verdiğinde Apple'ın gerçek hata mesajını görmek için (API ayrıntılı döner).
// Depo herkese açık: günlüğe kişisel bilgi (e-posta, telefon, ad) YAZILMAZ; yalnız dolu/boş bilgisi.
// Kullanım (GitHub Actions): ASC_API_KEY_P8, ASC_API_KEY_ID, ASC_API_ISSUER_ID ortamda; node scripts/ascBeta.mjs [derleme no]
import { createSign } from 'node:crypto';

const BUNDLE = 'com.perso1224.cupped';
const WHAT = 'Fincan ekleme, ana sayfa, ilerleme, pasaport ve paylaşım. Giriş isteğe bağlı.';
const { ASC_API_KEY_P8: P8, ASC_API_KEY_ID: KID, ASC_API_ISSUER_ID: ISS } = process.env;
if (!P8 || !KID || !ISS) {
  console.log('::error::Gizli değer eksik:', { ASC_API_KEY_P8: !!P8, ASC_API_KEY_ID: !!KID, ASC_API_ISSUER_ID: !!ISS });
  process.exit(1);
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'ES256', kid: KID, typ: 'JWT' });
  const body = b64({ iss: ISS, iat: now, exp: now + 1100, aud: 'appstoreconnect-v1' });
  const s = createSign('SHA256');
  s.update(`${head}.${body}`);
  const sig = s.sign({ key: P8.replace(/\\n/g, '\n'), dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${sig}`;
}
const T = token();

/** Apple'ın hata mesajlarını yazar (kod, başlık, ayrıntı, alan). */
async function api(method, path, body) {
  const r = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${T}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    // JSON değil
  }
  if (!r.ok) {
    console.log(`\n✖ ${method} ${path.split('?')[0]} → ${r.status}`);
    for (const e of json.errors ?? []) console.log(`  HATA: ${e.code} | ${e.title} | ${e.detail}${e.source ? ' | alan: ' + JSON.stringify(e.source) : ''}`);
  }
  return { ok: r.ok, json };
}

const app = (await api('GET', `/v1/apps?filter[bundleId]=${BUNDLE}`)).json.data?.[0];
if (!app) process.exit(1);
console.log('Uygulama bulundu | birincil dil:', app.attributes.primaryLocale);

const wanted = process.argv[2];
const builds = (await api('GET', `/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=10`)).json.data ?? [];
for (const b of builds) {
  const a = b.attributes;
  console.log(`Derleme ${a.version}: durum=${a.processingState} süresi doldu=${a.expired} şifreleme beyanı=${a.usesNonExemptEncryption}`);
}
const build = builds.find((b) => (wanted ? b.attributes.version === wanted : b.attributes.processingState === 'VALID' && !b.attributes.expired));
if (!build) {
  console.log('::error::Uygun derleme bulunamadı');
  process.exit(1);
}
console.log('\nSeçilen derleme:', build.attributes.version);

if (build.attributes.usesNonExemptEncryption == null) {
  const r = await api('PATCH', `/v1/builds/${build.id}`, { data: { type: 'builds', id: build.id, attributes: { usesNonExemptEncryption: false } } });
  console.log('Şifreleme beyanı yazıldı:', r.ok);
}

// Beta bilgileri: yalnız dolu/boş (kişisel bilgi yazılmaz)
const det = (await api('GET', `/v1/apps/${app.id}/betaAppReviewDetail`)).json.data?.attributes ?? {};
console.log('İnceleme bilgisi dolu mu:', Object.fromEntries(Object.entries(det).map(([k, v]) => [k, typeof v === 'boolean' ? v : !!v])));
const locs = (await api('GET', `/v1/apps/${app.id}/betaAppLocalizations`)).json.data ?? [];
for (const l of locs) {
  const a = l.attributes;
  console.log(`Beta bilgisi (${a.locale}): açıklama=${!!a.description} geri bildirim e-postası=${!!a.feedbackEmail} gizlilik linki=${!!a.privacyPolicyUrl} pazarlama linki=${!!a.marketingUrl}`);
}

// Ne test edilmeli (her dilde)
const bl = (await api('GET', `/v1/builds/${build.id}/betaBuildLocalizations`)).json.data ?? [];
for (const locale of [...new Set([...locs.map((l) => l.attributes.locale), ...bl.map((l) => l.attributes.locale)])]) {
  const cur = bl.find((l) => l.attributes.locale === locale);
  const r = cur
    ? await api('PATCH', `/v1/betaBuildLocalizations/${cur.id}`, { data: { type: 'betaBuildLocalizations', id: cur.id, attributes: { whatsNew: WHAT } } })
    : await api('POST', '/v1/betaBuildLocalizations', {
        data: { type: 'betaBuildLocalizations', attributes: { locale, whatsNew: WHAT }, relationships: { build: { data: { type: 'builds', id: build.id } } } },
      });
  console.log(`"Ne test edilmeli" (${locale}):`, r.ok ? 'tamam' : 'HATA');
}

// Dış gruplara ekle
const groups = (await api('GET', `/v1/betaGroups?filter[app]=${app.id}`)).json.data ?? [];
for (const g of groups) console.log(`Grup: ${g.attributes.name} | iç grup=${g.attributes.isInternalGroup} | genel link açık=${g.attributes.publicLinkEnabled}`);
for (const g of groups.filter((x) => !x.attributes.isInternalGroup)) {
  const r = await api('POST', `/v1/betaGroups/${g.id}/relationships/builds`, { data: [{ type: 'builds', id: build.id }] });
  console.log(`Derleme "${g.attributes.name}" grubuna eklendi:`, r.ok);
}

// Beta incelemesine gönder
const sub = await api('POST', '/v1/betaAppReviewSubmissions', {
  data: { type: 'betaAppReviewSubmissions', relationships: { build: { data: { type: 'builds', id: build.id } } } },
});
console.log('\nBeta incelemesine gönderim:', sub.ok ? `TAMAM (durum: ${sub.json.data?.attributes?.betaReviewState})` : 'HATA (yukarıdaki mesaja bakın)');
