import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import { coffeeColorSteps, COLOR_GRID } from './coffeeColor';
import { photoSquare } from './coffeeCheckRunner';
import { cachedEntries, thumbUrl } from './storage';
import { enqueue } from './store/queue';
import type { CupEntry } from './types';

/**
 * Fincanların kahve renkleri: fotoğraf telefonda bir kez okunur, sonuç küçük bir önbellekte kalır (yalnız bu telefonda;
 * yedeğe ve hesaba gitmez, "Verilerimi sil" `cupped.` anahtarlarıyla birlikte siler). Yeni fincanın rengi kayıttan birkaç
 * saniye sonra arka planda, eskilerin rengi poster açılınca okunur.
 *
 * Fotoğrafsız ya da rengi seçilemeyen fincan postere girmez: yönteme göre uydurulmuş bir kahverengi, "fincanlarımın
 * gerçek renkleri" sözünü bozardı.
 */
const KEY = 'cupped.cupColors.v1';
const SAVE_EVERY = 20;
const SHOW_EVERY = 4;
const AFTER_SAVE_MS = 6000;

/** Fotoğraf yolu → renk; null = bakıldı, seçilemedi. Fotoğraf değişince yolu da değişir (photos.ts). */
type Cache = Record<string, string | null>;
let cache: Cache | null = null;

export async function loadColorCache(): Promise<Cache> {
  // Bellekteki kopya tutulmaz sayılır: "Verilerimi sil" sonrası diskten boş gelir
  const next: Cache = {};
  try {
    const raw: unknown = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null');
    if (raw && typeof raw === 'object') {
      for (const [k, v] of Object.entries(raw)) if (v === null || (typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v))) next[k] = v;
    }
  } catch {
    // bozuk önbellek: renkler yeniden okunur
  }
  cache = next;
  return next;
}

const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

/** Tek fotoğrafın rengi. Okuma hatası `undefined`: önbelleğe yazılmaz, sonraki açılışta yeniden denenir. */
async function readColor(stored: string): Promise<string | null | undefined> {
  try {
    const uri = thumbUrl(stored);
    if (!uri) return undefined;
    const steps = coffeeColorSteps(await photoSquare(uri, COLOR_GRID), COLOR_GRID);
    for (;;) {
      await breathe(); // dokunma ve çizim araya girebilsin
      const s = steps.next();
      if (s.done) return s.value?.hex ?? null;
    }
  } catch {
    return undefined;
  }
}

/**
 * Diskteki güncel hâlin üstüne yazar: aynı anda okunan iki fincanın rengi birbirini silmez. Yazma kuyruğunda çalışır ve
 * yalnız duran fincanların rengini saklar: okuma sürerken silinen fincanın rengi kalmaz, "Verilerimi sil" ya da
 * çıkıştan sonra biten okuma önbelleği geri getirmez.
 */
function saveColors(mine: Cache): Promise<void> {
  return enqueue(async () => {
    const all = { ...(await loadColorCache()), ...mine };
    const entries = cachedEntries();
    if (entries) {
      const live = new Set(entries.map((e) => e.photoUri));
      for (const uri of Object.keys(all)) if (!live.has(uri)) delete all[uri];
    }
    cache = all;
    if (Object.keys(all).length) await AsyncStorage.setItem(KEY, JSON.stringify(all));
    else await AsyncStorage.removeItem(KEY);
  }).catch(() => {});
}

/**
 * Eksik renkleri sırayla okur. `stopped` true dönünce bırakır (ekran kapandı); o ana kadarki sonuçlar saklanır.
 */
export async function readMissingColors(uris: string[], onProgress: (c: Cache) => void, stopped: () => boolean, read = readColor): Promise<void> {
  const c = { ...(await loadColorCache()) };
  if (stopped()) return;
  onProgress({ ...c });
  let fresh = 0;
  const mine: Cache = {};
  const save = () => saveColors(mine);
  const failed: Cache = {};
  for (const uri of uris) {
    if (uri in c) continue;
    const color = await read(uri);
    if (stopped()) break;
    if (color === undefined) failed[uri] = null;
    else {
      c[uri] = color;
      mine[uri] = color;
    }
    fresh++;
    if (fresh % SHOW_EVERY === 0) onProgress({ ...c, ...failed });
    if (fresh % SAVE_EVERY === 0) await save();
  }
  if (Object.keys(mine).length) await save();
  if (!stopped()) onProgress({ ...c, ...failed });
}

/** Fincanın rengi okunacak fotoğrafı; fotoğrafsızsa, silindiyse ya da "kahveye benzemiyor" dendiyse null. */
function colorPhoto(id: string): string | null {
  const e = cachedEntries()?.find((x) => x.id === id);
  return e && e.photoCheck !== 'unsure' ? e.photoUri : null;
}

/**
 * Yeni kaydedilen ya da fotoğrafı sonradan eklenen fincanın rengini arka planda okur (yıl sonunda poster hazır olsun). Kayıt bittikten ve küçük kopya
 * hazırlandıktan sonra başlar, hiçbir şey beklemez ve hata fırlatmaz; okunamazsa poster açılınca yeniden denenir.
 */
export function readColorLater(id: string, delay = AFTER_SAVE_MS): void {
  if (!colorPhoto(id)) return;
  setTimeout(() => {
    const uri = colorPhoto(id); // bu arada silinmiş ya da fotoğrafı değişmiş olabilir
    if (uri) readMissingColors([uri], () => {}, () => false).catch(() => {});
  }, delay);
}

export type CupPalette = { colors: string[]; done: number; total: number; busy: boolean };

/** Fincanların renkleri, eskiden yeniye. `active` değilken hiçbir fotoğraf okunmaz. */
export function useCupColors(entries: CupEntry[], active: boolean): CupPalette {
  const [known, setKnown] = useState<Cache>(() => cache ?? {});
  const uris = useMemo(
    () =>
      entries
        // Kullanıcıya "kahveye benzemiyor" denmiş fotoğrafın rengi de okunmaz
        .filter((e): e is CupEntry & { photoUri: string } => !!e.photoUri && e.photoCheck !== 'unsure')
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((e) => e.photoUri),
    [entries],
  );
  useEffect(() => {
    if (!active) return;
    let stop = false;
    readMissingColors(uris, setKnown, () => stop);
    return () => {
      stop = true;
    };
  }, [active, uris]);
  return useMemo(() => {
    const seen = uris.filter((u) => u in known);
    return { colors: seen.map((u) => known[u]).filter((c): c is string => !!c), done: seen.length, total: uris.length, busy: seen.length < uris.length };
  }, [uris, known]);
}
