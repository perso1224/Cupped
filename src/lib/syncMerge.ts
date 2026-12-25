/**
 * Eşitleme kararı (saf fonksiyon, test edilir): telefondaki fincanlar + hesaptaki satırlar + son eşitlemede
 * görülen hâller ("known": id → özet) karşılaştırılır; ne yükleneceği, ne indirileceği, ne silineceği döner.
 *
 * - Yalnız telefonda: yüklenir (ya da hesapta silinmişse ve burada değişmediyse burada da silinir).
 * - Yalnız hesapta: daha önce görülmüşse burada silinmiştir → hesapta da silinir; görülmemişse indirilir
 *   (yeniden kurulum, başka cihaz).
 * - İkisinde de farklıysa: hangisi son eşitlemeden beri değiştiyse o kazanır; ikisi de değiştiyse telefon kazanır
 *   (telefondaki fotoğrafsızsa hesaptaki fotoğraf kalır).
 */
import { normalizeEntry } from './entries';
import type { CupEntry } from './types';

export type RemoteCup = { id: string; data: unknown; deleted: boolean };

export type MergePlan = {
  upload: CupEntry[];
  deleteRemote: string[];
  download: CupEntry[];
  deleteLocal: string[];
  known: Record<string, string>;
};

/** Aynı anahtar kümesi (aynı sırada) için sıralanmış, JSON'lanmış anahtar önekleri; kayıtlar hep aynı şekilde olduğundan sıralama bir kez yapılır. */
const KEY_PLAN_CACHE = new Map<string, { keys: string[]; prefixes: string[] }>();

function keyPlan(o: Record<string, unknown>): { keys: string[]; prefixes: string[] } {
  const raw = Object.keys(o);
  const sig = raw.join('\u0000');
  let plan = KEY_PLAN_CACHE.get(sig);
  if (!plan) {
    const keys = raw.slice().sort();
    plan = { keys, prefixes: keys.map((k) => `${JSON.stringify(k)}:`) };
    if (KEY_PLAN_CACHE.size < 500) KEY_PLAN_CACHE.set(sig, plan);
  }
  return plan;
}

/** Anahtar sırasından bağımsız metin (veritabanı JSON alanlarının sırasını değiştirir). */
export function stableStringify(v: unknown): string {
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'null';
  if (v === null) return 'null';
  if (Array.isArray(v)) {
    let out = '[';
    for (let i = 0; i < v.length; i++) {
      if (i) out += ',';
      const part = stableStringify(v[i]);
      if (part !== undefined) out += part;
    }
    return `${out}]`;
  }
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const { keys, prefixes } = keyPlan(o);
    let out = '{';
    let first = true;
    for (let i = 0; i < keys.length; i++) {
      const val = o[keys[i]];
      if (val === undefined) continue;
      if (!first) out += ',';
      first = false;
      out += prefixes[i] + stableStringify(val);
    }
    return `${out}}`;
  }
  return JSON.stringify(v ?? null);
}

function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(36)}.${s.length.toString(36)}`;
}

/** Kısa özet (FNV-1a); yalnız "değişti mi" karşılaştırması için. */
/**
 * Telefondaki fincan nesnesi başına normal biçim + özet bir kez hesaplanır (fincanlar yerinde değiştirilmez;
 * değişen fincan yeni nesnedir). Binlerce fincanda her eşitlemede hepsini yeniden özetlemek telefonu takıltıyordu.
 */
const memo = new WeakMap<object, { norm: CupEntry; hash: string }>();
function normHash(e: CupEntry): { norm: CupEntry; hash: string } {
  let m = memo.get(e);
  if (!m) {
    const norm = normalizeEntry(e) ?? e;
    m = { norm, hash: fnv(stableStringify(norm)) };
    memo.set(e, m);
  }
  return m;
}

export function entryHash(e: CupEntry): string {
  return normHash(e).hash;
}

/** Zaten normalleştirilmiş kayıt için (normalizeEntry idempotent): ikinci normalleştirme atlanır. */
function hashNormalized(e: CupEntry): string {
  return fnv(stableStringify(e));
}

/**
 * partial: hesaptan yalnız son eşitlemeden beri değişen satırlar geldi. Gelmeyen satır "son görüldüğü gibi"
 * (known) sayılır: telefonda değişmediyse dokunulmaz, değiştiyse yüklenir; telefonda yoksa silinmiştir.
 * hasPhoto: fotoğrafın dosyası bu telefonda var mı.
 */
export function planMerge(local: CupEntry[], remote: RemoteCup[], known: Record<string, string>, partial = false, hasPhoto: (photoUri: string) => boolean = () => true, sent: (photoUri: string) => boolean = () => false): MergePlan {
  const plan: MergePlan = { upload: [], deleteRemote: [], download: [], deleteLocal: [], known: {} };
  // İki taraf da aynı biçime getirilir (eksik alanlar null), yoksa aynı fincan "farklı" görünür
  const L = new Map(local.map((e) => [e.id, normHash(e)]));
  const R = new Map<string, { entry: CupEntry | null; deleted: boolean }>();
  const unreadable = new Set<string>();
  for (const r of remote) {
    const entry = r.deleted ? null : normalizeEntry(r.data);
    // Bu sürümün okuyamadığı hesap kaydı (daha yeni bir sürüm yazmış): dokunulmaz
    if (!r.deleted && !entry) {
      if (known[r.id] !== undefined) unreadable.add(r.id);
      continue;
    }
    R.set(r.id, { entry, deleted: r.deleted });
  }
  const ids = new Set([...L.keys(), ...R.keys()]);
  // Kısmi çekimde: telefonda silinmiş ve hesapta değişmemiş (gelmemiş) fincanlar
  if (partial) for (const id of Object.keys(known)) if (!L.has(id) && !R.has(id)) plan.deleteRemote.push(id);
  for (const id of ids) {
    const lm = L.get(id);
    const l = lm?.norm;
    const r = R.get(id);
    const k = known[id];
    // '?özet': eklemenin yanıtı kayboldu ama satırı yazan bu telefon (sync.ts). Satır hesapta varsa o hali görülmüştür.
    const seen = k?.replace(/^\?/, '');
    if (l && !r) {
      const hl = lm!.hash;
      // Tam çekimde de: burada değişmemiş eski hali, daha yeni sürümün yazdığı satırı ezmesin
      if (!((partial || unreadable.has(id)) && k === hl)) plan.upload.push(l);
      plan.known[id] = hl;
    } else if (l && r?.deleted) {
      const hl = lm!.hash;
      // Başka cihazda silindi; burada son eşitlemeden beri değişmediyse burada da silinir
      if (hl === seen) plan.deleteLocal.push(id);
      else {
        plan.upload.push(l);
        plan.known[id] = hl;
      }
    } else if (l && r?.entry) {
      const hl = lm!.hash;
      const hr = hashNormalized(r.entry);
      if (hl === hr) plan.known[id] = hl;
      else if (hl === seen) {
        plan.download.push(r.entry);
        plan.known[id] = hr;
      } else if (r.entry.photoUri && r.entry.photoUri !== l.photoUri && (!l.photoUri || !hasPhoto(l.photoUri) || (hr !== seen && sent(l.photoUri)))) {
        // Fotoğraf uygulamada kaldırılamaz, yalnız değiştirilir: burada yoksa ya yedek dosyasından geri yüklenmiştir
        // (yedek fotoğraf taşımaz) ya da başka cihazda eklenmiştir.
        // Dosyası bu telefonda olmayan (inmemiş) eski fotoğraf da hesaptaki yenisini ezmez. Bilgiler telefondan, fotoğraf hesaptan alınır.
        const both = { ...l, photoUri: r.entry.photoUri, photoCheck: l.photoCheck ?? r.entry.photoCheck };
        const hb = hashNormalized(normalizeEntry(both) ?? both);
        plan.download.push(both);
        if (hb !== hr) plan.upload.push(both);
        plan.known[id] = hb;
      } else {
        plan.upload.push(l);
        plan.known[id] = hl;
      }
    } else if (!l && r?.entry) {
      if (k !== undefined) plan.deleteRemote.push(id);
      else {
        plan.download.push(r.entry);
        plan.known[id] = hashNormalized(r.entry);
      }
    }
  }
  return plan;
}
