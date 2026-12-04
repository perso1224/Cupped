/**
 * Eşitleme kararı (saf fonksiyon, test edilir): telefondaki fincanlar + hesaptaki satırlar + son eşitlemede
 * görülen hâller ("known": id → özet) karşılaştırılır; ne yükleneceği, ne indirileceği, ne silineceği döner.
 *
 * - Yalnız telefonda: yüklenir (ya da hesapta silinmişse ve burada değişmediyse burada da silinir).
 * - Yalnız hesapta: daha önce görülmüşse burada silinmiştir → hesapta da silinir; görülmemişse indirilir
 *   (yeniden kurulum, başka cihaz).
 * - İkisinde de farklıysa: hangisi son eşitlemeden beri değiştiyse o kazanır; ikisi de değiştiyse telefon kazanır.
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

/** Anahtar sırasından bağımsız metin (veritabanı JSON alanlarının sırasını değiştirir). */
export function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

/** Kısa özet (FNV-1a); yalnız "değişti mi" karşılaştırması için. */
export function entryHash(e: CupEntry): string {
  const s = stableStringify(normalizeEntry(e) ?? e);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(36)}.${s.length.toString(36)}`;
}

/**
 * partial: hesaptan yalnız son eşitlemeden beri değişen satırlar geldi. Gelmeyen satır "son görüldüğü gibi"
 * (known) sayılır: telefonda değişmediyse dokunulmaz, değiştiyse yüklenir; telefonda yoksa silinmiştir.
 */
export function planMerge(local: CupEntry[], remote: RemoteCup[], known: Record<string, string>, partial = false): MergePlan {
  const plan: MergePlan = { upload: [], deleteRemote: [], download: [], deleteLocal: [], known: {} };
  // İki taraf da aynı biçime getirilir (eksik alanlar null), yoksa aynı fincan "farklı" görünür
  const L = new Map(local.map((e) => [e.id, normalizeEntry(e) ?? e]));
  const R = new Map<string, { entry: CupEntry | null; deleted: boolean }>();
  for (const r of remote) {
    const entry = r.deleted ? null : normalizeEntry(r.data);
    // Bu sürümün okuyamadığı hesap kaydı (daha yeni bir sürüm yazmış): dokunulmaz
    if (!r.deleted && !entry) continue;
    R.set(r.id, { entry, deleted: r.deleted });
  }
  const ids = new Set([...L.keys(), ...R.keys()]);
  // Kısmi çekimde: telefonda silinmiş ve hesapta değişmemiş (gelmemiş) fincanlar
  if (partial) for (const id of Object.keys(known)) if (!L.has(id) && !R.has(id)) plan.deleteRemote.push(id);
  for (const id of ids) {
    const l = L.get(id);
    const r = R.get(id);
    const k = known[id];
    if (l && !r) {
      const hl = entryHash(l);
      if (!(partial && k === hl)) plan.upload.push(l);
      plan.known[id] = hl;
    } else if (l && r?.deleted) {
      const hl = entryHash(l);
      // Başka cihazda silindi; burada son eşitlemeden beri değişmediyse burada da silinir
      if (k !== undefined && hl === k) plan.deleteLocal.push(id);
      else {
        plan.upload.push(l);
        plan.known[id] = hl;
      }
    } else if (l && r?.entry) {
      const hl = entryHash(l);
      const hr = entryHash(r.entry);
      if (hl === hr) plan.known[id] = hl;
      else if (hl === k) {
        plan.download.push(r.entry);
        plan.known[id] = hr;
      } else {
        plan.upload.push(l);
        plan.known[id] = hl;
      }
    } else if (!l && r?.entry) {
      if (k !== undefined) plan.deleteRemote.push(id);
      else {
        plan.download.push(r.entry);
        plan.known[id] = entryHash(r.entry);
      }
    }
  }
  return plan;
}
