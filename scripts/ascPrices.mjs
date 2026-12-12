// Abonelik fiyatları: ABD fiyatı plandaki gibi (aylık 3,99 $, yıllık 24,99 $), diğer ülkeler Apple'ın eşdeğer fiyatları.
// Türkiye (TUR) dokunulmaz (ayrı TL fiyatı). Kullanım: node scripts/ascPrices.mjs [dry|apply]
import { createSign } from 'node:crypto';

const BUNDLE = 'com.perso1224.cupped';
const APPLY = process.argv[2] === 'apply';
const TARGET_USD = { cupped_premium_monthly: '3.99', cupped_premium_annual: '24.99' };
const KEEP = new Set(['TUR', 'CHN']); // Türkiye kendi fiyatı; Çin satışta değil

const { ASC_API_KEY_P8: P8, ASC_API_KEY_ID: KID, ASC_API_ISSUER_ID: ISS } = process.env;
if (!P8 || !KID || !ISS) process.exit(1);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = b64({ alg: 'ES256', kid: KID, typ: 'JWT' });
const body = b64({ iss: ISS, iat: now, exp: now + 1100, aud: 'appstoreconnect-v1' });
const sg = createSign('SHA256');
sg.update(`${head}.${body}`);
const T = `${head}.${body}.${sg.sign({ key: P8.replace(/\\n/g, '\n'), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
let failures = 0;
async function api(method, path, data) {
  const r = await fetch(path.startsWith('http') ? path : `https://api.appstoreconnect.apple.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${T}`, 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  });
  const text = await r.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    /* boş */
  }
  if (!r.ok) {
    failures++;
    console.log(`✖ ${method} ${path.split('?')[0].replace('https://api.appstoreconnect.apple.com', '')} → ${r.status}`);
    for (const e of json.errors ?? []) console.log(`  HATA: ${e.code} | ${e.detail}`);
  }
  return { ok: r.ok, json };
}
async function all(path) {
  const out = [];
  const inc = [];
  let next = path;
  while (next) {
    const { ok, json } = await api('GET', next);
    if (!ok) break;
    out.push(...(json.data ?? []));
    inc.push(...(json.included ?? []));
    next = json.links?.next;
  }
  return { data: out, included: inc };
}

const app = (await api('GET', `/v1/apps?filter[bundleId]=${BUNDLE}`)).json.data?.[0];
const groups = (await all(`/v1/apps/${app.id}/subscriptionGroups`)).data;
for (const g of groups) {
  for (const sub of (await all(`/v1/subscriptionGroups/${g.id}/subscriptions`)).data) {
    const pid = sub.attributes.productId;
    const usd = TARGET_USD[pid];
    if (!usd) continue;
    // ABD'deki hedef fiyat noktası
    const pts = (await all(`/v1/subscriptions/${sub.id}/pricePoints?filter[territory]=USA&limit=200`)).data;
    const base = pts.find((p) => p.attributes.customerPrice === usd);
    if (!base) {
      console.log(`::error::${pid}: ABD'de ${usd} fiyat noktası yok`);
      failures++;
      continue;
    }
    // Diğer ülkelerdeki eşdeğerleri
    const eq = await all(`/v1/subscriptionPricePoints/${base.id}/equalizations?limit=200&include=territory`);
    const points = [base, ...eq.data].map((p) => ({ id: p.id, terr: p.relationships?.territory?.data?.id ?? 'USA', price: p.attributes.customerPrice }));
    // Mevcut fiyatlar (ülke başına)
    const cur = await all(`/v1/subscriptions/${sub.id}/prices?include=territory,subscriptionPricePoint&limit=200`);
    const curByTerr = new Map();
    for (const p of cur.data) {
      const t = p.relationships?.territory?.data?.id;
      const ppId = p.relationships?.subscriptionPricePoint?.data?.id;
      const pp = cur.included.find((x) => x.type === 'subscriptionPricePoints' && x.id === ppId);
      if (t) curByTerr.set(t, pp?.attributes?.customerPrice);
    }
    const todo = points.filter((p) => !KEEP.has(p.terr) && curByTerr.get(p.terr) !== p.price);
    console.log(`${pid}: ABD ${curByTerr.get('USA')} → ${usd} · değişecek ülke: ${todo.length}/${points.length} · Türkiye: ${curByTerr.get('TUR')} (dokunulmaz)`);
    console.log(`  örnek: ${todo.slice(0, 5).map((p) => `${p.terr} ${curByTerr.get(p.terr)}→${p.price}`).join(', ')}`);
    if (!APPLY) continue;
    let ok = 0;
    for (const p of todo) {
      const r = await api('POST', '/v1/subscriptionPrices', {
        data: {
          type: 'subscriptionPrices',
          attributes: { preserveCurrentPrice: false },
          relationships: {
            subscription: { data: { type: 'subscriptions', id: sub.id } },
            subscriptionPricePoint: { data: { type: 'subscriptionPricePoints', id: p.id } },
            territory: { data: { type: 'territories', id: p.terr } },
          },
        },
      });
      if (r.ok) ok++;
    }
    console.log(`✔ ${pid}: ${ok}/${todo.length} ülke güncellendi`);
  }
}
if (failures) {
  console.log(`::warning::${failures} istek başarısız`);
  process.exit(APPLY ? 1 : 0);
}
