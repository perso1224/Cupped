// App Store sayfası: İngilizce (en-US) yerelleştirme + tüm ülkeler (Çin hariç) + aboneliklerin ülke ve İngilizce adları.
// Kullanım (GitHub Actions, ASC_API_KEY_* gizli değerleri): node scripts/ascListing.mjs [dry|apply]
// dry: yalnız mevcut durumu yazar, hiçbir şey değiştirmez. Depo herkese açık: kişisel bilgi yazılmaz.
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const BUNDLE = 'com.perso1224.cupped';
const APPLY = process.argv[2] === 'apply';
const SKIP_TERRITORIES = new Set(['CHN']); // Çin: ICP kaydı yok
const EN = {
  name: 'Cupped: Coffee Journal', // "Cupped" İngilizce mağazada başka uygulamada (12 Ara)
  subtitle: 'Every cup, a palate profile',
  privacyPolicyUrl: 'https://perso1224.github.io/Cupped/en/privacy.html',
  description: readFileSync(new URL('../store/en-description.txt', import.meta.url), 'utf8').trim(),
  keywords: 'espresso,pour over,v60,barista,latte,cafe,tasting,brew,beans,turkish,journal,match,streak,passport',
  promotionalText:
    'What did you drink today? Log it in seconds and find your palate type. A friend without the app can check your Palate Match in their browser.',
  supportUrl: 'https://perso1224.github.io/Cupped/en/#support',
  marketingUrl: 'https://perso1224.github.io/Cupped/en/',
};
const SUB_EN = {
  cupped_premium_monthly: { name: 'Cupped Premium Monthly', description: 'Unlimited cups and all features' },
  cupped_premium_annual: { name: 'Cupped Premium Yearly', description: 'Unlimited cups and all features' },
};

const { ASC_API_KEY_P8: P8, ASC_API_KEY_ID: KID, ASC_API_ISSUER_ID: ISS } = process.env;
if (!P8 || !KID || !ISS) {
  console.log('::error::Gizli değer eksik');
  process.exit(1);
}
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'ES256', kid: KID, typ: 'JWT' });
  const body = b64({ iss: ISS, iat: now, exp: now + 1100, aud: 'appstoreconnect-v1' });
  const s = createSign('SHA256');
  s.update(`${head}.${body}`);
  return `${head}.${body}.${s.sign({ key: P8.replace(/\\n/g, '\n'), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}
const T = token();
let failures = 0;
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
    /* JSON değil */
  }
  if (!r.ok) {
    failures++;
    console.log(`✖ ${method} ${path.split('?')[0]} → ${r.status}`);
    for (const e of json.errors ?? []) console.log(`  HATA: ${e.code} | ${e.title} | ${e.detail}`);
  }
  return { ok: r.ok, json };
}
async function all(path) {
  const out = [];
  let next = `https://api.appstoreconnect.apple.com${path}`;
  while (next) {
    const { ok, json } = await api('GET', next.replace('https://api.appstoreconnect.apple.com', ''));
    if (!ok) break;
    out.push(...(json.data ?? []));
    next = json.links?.next;
  }
  return out;
}
const write = async (method, path, body, label) => {
  if (!APPLY) return console.log(`(dry) ${label}`);
  const r = await api(method, path, body);
  if (r.ok) console.log(`✔ ${label}`);
  return r;
};

const app = (await api('GET', `/v1/apps?filter[bundleId]=${BUNDLE}`)).json.data?.[0];
if (!app) process.exit(1);
console.log(`Uygulama: birincil dil ${app.attributes.primaryLocale} · mod: ${APPLY ? 'UYGULA' : 'yalnız bak'}`);

// 1) Uygulama bilgisi (ad, alt başlık, gizlilik adresi) – düzenlenebilir appInfo
const infos = await all(`/v1/apps/${app.id}/appInfos`);
const info = infos.find((i) => !['READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_INFO'].includes(i.attributes.appStoreState ?? i.attributes.state)) ?? infos[0];
const infoLocs = await all(`/v1/appInfos/${info.id}/appInfoLocalizations`);
console.log('Uygulama bilgisi dilleri:', infoLocs.map((l) => l.attributes.locale).join(', '));
const infoEn = infoLocs.find((l) => l.attributes.locale === 'en-US');
const infoAttrs = { name: EN.name, subtitle: EN.subtitle, privacyPolicyUrl: EN.privacyPolicyUrl };
// Ad başka hesapta kullanılıyorsa sıradaki aday denenir (409 DUPLICATE_NAME)
const NAMES = [EN.name, 'Cupped: Coffee Diary', 'Cupped Coffee Journal', 'Cupped - Coffee Log', 'Cupped: Palate Diary'];
if (infoEn) await write('PATCH', `/v1/appInfoLocalizations/${infoEn.id}`, { data: { type: 'appInfoLocalizations', id: infoEn.id, attributes: { subtitle: EN.subtitle, privacyPolicyUrl: EN.privacyPolicyUrl } } }, `en-US uygulama bilgisi güncellendi (ad: ${infoEn.attributes.name})`);
else if (!APPLY) console.log('(dry) en-US uygulama bilgisi eklenecek');
else {
  for (const name of NAMES) {
    const r = await api('POST', '/v1/appInfoLocalizations', { data: { type: 'appInfoLocalizations', attributes: { locale: 'en-US', ...infoAttrs, name }, relationships: { appInfo: { data: { type: 'appInfos', id: info.id } } } } });
    if (r.ok) {
      failures = 0;
      console.log(`✔ en-US uygulama bilgisi eklendi · ad: ${name}`);
      break;
    }
    console.log(`  ad kabul edilmedi: ${name}`);
  }
}

// 2) Sürüm sayfası (açıklama, anahtar kelimeler…) – hazırlanan iOS sürümü
const versions = await all(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS`);
const ver = versions.find((v) => ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED'].includes(v.attributes.appStoreState ?? v.attributes.appVersionState));
if (!ver) console.log('::warning::Düzenlenebilir iOS sürümü yok');
else {
  const vLocs = await all(`/v1/appStoreVersions/${ver.id}/appStoreVersionLocalizations`);
  console.log(`Sürüm ${ver.attributes.versionString} dilleri:`, vLocs.map((l) => l.attributes.locale).join(', '));
  const vEn = vLocs.find((l) => l.attributes.locale === 'en-US');
  const vAttrs = { description: EN.description, keywords: EN.keywords, promotionalText: EN.promotionalText, supportUrl: EN.supportUrl, marketingUrl: EN.marketingUrl };
  // İnceleme notu (App Review): mağaza sürümünde gizli deneme bölümü kapalı; not ödeme ekranına Ayarlar'dan gider
  const notes = readFileSync(new URL('../store/review-notes.txt', import.meta.url), 'utf8').trim();
  const det = (await api('GET', `/v1/appStoreVersions/${ver.id}/appStoreReviewDetail`)).json.data;
  if (det) {
    const old = det.attributes.notes ?? '';
    console.log(`İnceleme notu: ${old.includes('5') && /tap|dokun/i.test(old) ? 'eski (5 dokunuş)' : old ? 'dolu' : 'boş'}`);
    if (old.trim() !== notes) await write('PATCH', `/v1/appStoreReviewDetails/${det.id}`, { data: { type: 'appStoreReviewDetails', id: det.id, attributes: { notes } } }, 'inceleme notu güncellendi');
  }
  if (vEn) await write('PATCH', `/v1/appStoreVersionLocalizations/${vEn.id}`, { data: { type: 'appStoreVersionLocalizations', id: vEn.id, attributes: vAttrs } }, 'en-US sürüm metinleri güncellendi');
  else await write('POST', '/v1/appStoreVersionLocalizations', { data: { type: 'appStoreVersionLocalizations', attributes: { locale: 'en-US', ...vAttrs }, relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: ver.id } } } } }, 'en-US sürüm metinleri eklendi');
}

// 3) Ülkeler: Çin hariç hepsi
const territories = (await all('/v1/territories?limit=200')).map((t) => t.id);
console.log('Toplam ülke:', territories.length);
const avail = (await api('GET', `/v1/apps/${app.id}/appAvailabilityV2`)).json.data;
if (avail) {
  const tas = await all(`/v2/appAvailabilities/${avail.id}/territoryAvailabilities?limit=200&include=territory`);
  const off = tas.filter((t) => !t.attributes.available && !SKIP_TERRITORIES.has(t.relationships?.territory?.data?.id ?? t.id));
  console.log(`Açık ülke: ${tas.length - off.length - [...SKIP_TERRITORIES].length}/${tas.length}, açılacak: ${off.length}`);
  let n = 0;
  for (const t of off) {
    const r = await write('PATCH', `/v1/territoryAvailabilities/${t.id}`, { data: { type: 'territoryAvailabilities', id: t.id, attributes: { available: true } } }, `ülke açıldı`);
    if (!APPLY || r?.ok) n++;
  }
  if (APPLY) console.log(`Açılan ülke: ${n}/${off.length}`);
} else console.log('::warning::Uygulama ülke kaydı okunamadı');

// 4) Abonelikler: ülkeler (Çin hariç) + İngilizce ad
const groups = await all(`/v1/apps/${app.id}/subscriptionGroups`);
for (const g of groups) {
  for (const sub of await all(`/v1/subscriptionGroups/${g.id}/subscriptions`)) {
    const pid = sub.attributes.productId;
    const locs = await all(`/v1/subscriptions/${sub.id}/subscriptionLocalizations`);
    console.log(`Abonelik ${pid}: diller ${locs.map((l) => l.attributes.locale).join(', ')} · durum ${sub.attributes.state}`);
    const en = SUB_EN[pid];
    if (en && !locs.some((l) => l.attributes.locale === 'en-US')) {
      await write('POST', '/v1/subscriptionLocalizations', { data: { type: 'subscriptionLocalizations', attributes: { locale: 'en-US', ...en }, relationships: { subscription: { data: { type: 'subscriptions', id: sub.id } } } } }, `${pid} İngilizce ad eklendi`);
    }
    // Abonelik inceleme notu: "5 kez dokun" yolu mağaza sürümünde yok; ödeme ekranı Ayarlar > Cupped Premium
    const subNote = 'A 14-day free trial starts with the first saved cup (no payment details needed). After the trial, adding new cups requires Cupped Premium. The subscription screen can be opened any time from Settings > Cupped Premium.';
    if ((sub.attributes.reviewNote ?? '') !== subNote) await write('PATCH', `/v1/subscriptions/${sub.id}`, { data: { type: 'subscriptions', id: sub.id, attributes: { reviewNote: subNote } } }, `${pid} inceleme notu güncellendi`);
    const terr = territories.filter((t) => !SKIP_TERRITORIES.has(t));
    await write(
      'POST',
      '/v1/subscriptionAvailabilities',
      { data: { type: 'subscriptionAvailabilities', attributes: { availableInNewTerritories: false }, relationships: { subscription: { data: { type: 'subscriptions', id: sub.id } }, availableTerritories: { data: terr.map((id) => ({ type: 'territories', id })) } } } },
      `${pid} ${terr.length} ülkede satışa açıldı`,
    );
  }
}
if (failures) {
  console.log(`::warning::${failures} istek başarısız (yukarıdaki HATA satırlarına bak)`);
  process.exit(APPLY ? 1 : 0);
}
