// Fincan fotoğrafları: kalıcı klasör (cups/), liste küçük kopyaları (cups/thumbs/) ve hesaba yükleme kopyası.
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Telefondaki fotoğraf dosyası (göreli yoldan). */
export function photoFile(stored: string): File {
  return new File(Paths.document, stored);
}

/** Hesaba giden kopyanın genişliği: telefondaki 1080 piksellik fotoğraf (paylaşım kartları için) yerinde kalır. */
const ACCOUNT_PHOTO_WIDTH = 720;

/**
 * Hesaba yüklenecek fotoğrafın baytları: 720 piksellik JPEG kopya (~yarı boyut; ücretsiz Supabase deposu 1 GB,
 * fotoğraf sayısı kapasitenin ilk dolan sınırı). Telefondaki dosyaya dokunulmaz. Küçültülemezse sınır (5 MB) içindeki
 * orijinal gider; o da sığmazsa null: o fotoğraf hesaba gitmez ama eşitlemenin geri kalanı durmaz.
 */
export async function photoBytesForUpload(stored: string, limit: number): Promise<ArrayBuffer | null> {
  const f = photoFile(stored);
  if (!f.exists) return null;
  let width = 0;
  try {
    const probe = await ImageManipulator.manipulate(f.uri).renderAsync();
    width = probe.width;
    probe.release?.();
  } catch {
    return f.size <= limit ? f.arrayBuffer() : null;
  }
  for (const compress of [0.75, 0.6]) {
    try {
      const ctx = ImageManipulator.manipulate(f.uri);
      if (width > ACCOUNT_PHOTO_WIDTH) ctx.resize({ width: ACCOUNT_PHOTO_WIDTH });
      const img = await ctx.renderAsync();
      const saved = await img.saveAsync({ compress, format: SaveFormat.JPEG });
      const out = new File(saved.uri);
      // Küçük orijinal yeniden sıkıştırınca büyüyebilir: hangisi küçükse o
      const useOriginal = f.size <= limit && f.size <= out.size;
      const bytes = useOriginal ? await f.arrayBuffer() : out.size <= limit ? await out.arrayBuffer() : null;
      try {
        out.delete();
      } catch {
        // geçici kopya önbellekte kalır
      }
      if (bytes) return bytes;
    } catch {
      break; // küçültülemedi: orijinale düş
    }
  }
  return f.size <= limit ? f.arrayBuffer() : null;
}

const KEEP_DIR = 'cupped-paylas-';

/**
 * Android'de paylaşılacak fotoğrafların önbellek kopyaları: alan uygulama dosyayı pencere kapandıktan sonra okuyabilir,
 * o sırada çıkış yapılırsa asıl dosya silinmiş olur. release 2 dk sonra siler; yarıda kalan eskiler burada temizlenir.
 */
export async function copyPhotosForShare(stored: string[]): Promise<{ uris: string[]; release: () => void }> {
  const now = Date.now();
  for (const d of Paths.cache.list()) {
    if (d instanceof Directory && d.name.startsWith(KEEP_DIR) && now - Number(d.name.slice(KEEP_DIR.length)) > 600000) d.delete();
  }
  const dir = new Directory(Paths.cache, `${KEEP_DIR}${now}`);
  dir.create({ intermediates: true, idempotent: true });
  const uris: string[] = [];
  for (const [i, p] of stored.entries()) {
    const to = new File(dir, `Cupped-${i + 1}.jpg`);
    await photoFile(p).copy(to);
    uris.push(to.uri);
  }
  const release = () =>
    void setTimeout(() => {
      try {
        dir.delete();
      } catch {
        // geçici kopya önbellekte kalır
      }
    }, 120000);
  return { uris, release };
}

/** İndirilen fotoğraf için klasörü hazırlar ve küçük kopyasını üretir. */
export function photoTarget(stored: string): File {
  const dir = new Directory(Paths.document, 'cups');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new File(Paths.document, stored);
}
export function preparePhotoThumb(stored: string): Promise<void> {
  return makeThumb(stored).catch(() => {});
}

/**
 * Kameradan/galeriden gelen geçici fotoğrafı kalıcı klasöre kopyalar.
 * Göreli yol döner ("cups/<id>.jpg"); ekranda photoUrl() ile tam adrese çevrilir.
 */
// Kullanıcı formu doldururken fotoğraf önceden küçültülür; Kaydet'e basınca hazır kopya kullanılır (kayıt beklemez)
const prepared = new Map<string, Promise<string>>();

/** Kameradan/galeriden gelen fotoğrafı arka planda küçültmeye başlar (sonuç persistPhoto'da kullanılır). */
export function prepareShrink(tempUri: string, width?: number): void {
  if (!prepared.has(tempUri)) prepared.set(tempUri, shrinkPhoto(tempUri, width));
}

/**
 * Önceden küçültülmüş kopya (yoksa orijinal). Kahve kontrolü bunu kullanır: 48 MP fotoğraf aynı anda iki kez
 * çözülmesin (düşük bellekli Android telefonda çökme). Küçültme hiç hata fırlatmaz.
 */
export async function preparedPhoto(tempUri: string): Promise<string> {
  return (await prepared.get(tempUri)) ?? tempUri;
}

export async function persistPhoto(tempUri: string, id: string, opts: { version?: string; width?: number } = {}): Promise<string> {
  const { version } = opts;
  const dir = new Directory(Paths.document, 'cups');
  if (!dir.exists) dir.create({ intermediates: true });
  // Düzenlemede yeni ad: aynı adı kullanmak görüntü önbelleğinde eski fotoğrafı gösterebilir.
  const name = version ? `${id}-${version}.jpg` : `${id}.jpg`;
  const dest = new File(dir, name);
  if (dest.exists) dest.delete();
  const ready = prepared.get(tempUri);
  prepared.delete(tempUri);
  const source = await (ready ?? shrinkPhoto(tempUri, opts.width));
  await new File(source).copy(dest);
  if (source !== tempUri) {
    try {
      new File(source).delete(); // küçültülmüş geçici kopya
    } catch {
      // önemli değil
    }
  }
  // Listeler için küçük kopya (tam boy fotoğrafı her satırda çözmek bellek ve hız harcar)
  // Küçük kopya arka planda hazırlanır: kayıt (ve sonuç ekranı) onu beklemesin; hazır olana kadar liste tam boyu gösterir
  thumbPending.add(`cups/${name}`);
  queueThumb(`cups/${name}`);
  return `cups/${name}`;
}

/** Liste küçük resmi genişliği (piksel). 64 pt satır × 3x ekran ≈ 192; biraz pay. */
const THUMB_WIDTH = 240;
const thumbPath = (stored: string) => stored.replace(/^cups\//, 'cups/thumbs/');
const thumbPending = new Set<string>();

async function makeThumb(stored: string): Promise<void> {
  const src = new File(Paths.document, stored);
  if (!src.exists) return;
  const dir = new Directory(Paths.document, 'cups', 'thumbs');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const img = await ImageManipulator.manipulate(src.uri).resize({ width: THUMB_WIDTH }).renderAsync();
  const saved = await img.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  // Bu sırada fincan silindiyse küçük kopya sahipsiz kalmasın
  if (!new File(Paths.document, stored).exists) {
    new File(saved.uri).delete();
    return;
  }
  const dest = new File(Paths.document, thumbPath(stored));
  if (dest.exists) dest.delete();
  new File(saved.uri).moveSync(dest);
}

// Eski fotoğrafların küçük kopyaları tek tek hazırlanır (yüzlerce fotoğraf aynı anda çözülüp bellek taşmasın)
let thumbQueue: Promise<unknown> = Promise.resolve();
function queueThumb(stored: string) {
  thumbQueue = thumbQueue.then(() => makeThumb(stored)).catch(() => {});
}

/**
 * Listeler (geçmiş, son fincanlar, Fincan Duvarı) için küçük resim adresi. Küçük kopya yoksa tam boy döner ve
 * küçük kopya arka planda hazırlanır (eski fincanlar için; bir sonraki açılışta kullanılır).
 */
export function thumbUrl(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (stored.includes('://') || !stored.startsWith('cups/')) return photoUrl(stored);
  try {
    const t = new File(Paths.document, thumbPath(stored));
    if (t.exists) return t.uri;
  } catch {
    return photoUrl(stored);
  }
  if (!thumbPending.has(stored)) {
    thumbPending.add(stored);
    queueThumb(stored);
  }
  return photoUrl(stored);
}

/** Kamera fotoğrafları ~8MP; kart için 1080 piksel genişlik yeterli (fincan başına ~3MB yerine ~250KB). */
const MAX_PHOTO_WIDTH = 1080;
async function shrinkPhoto(uri: string, knownWidth?: number): Promise<string> {
  try {
    // Genişlik kameradan/galeriden biliniyorsa görüntü tek kez çözülür (büyük fotoğraflarda bellek sıçraması olmasın)
    let width = knownWidth;
    if (!width) {
      const probe = await ImageManipulator.manipulate(uri).renderAsync();
      width = probe.width;
      probe.release?.();
    }
    const ctx = ImageManipulator.manipulate(uri);
    if (width > MAX_PHOTO_WIDTH) ctx.resize({ width: MAX_PHOTO_WIDTH });
    const img = await ctx.renderAsync();
    const saved = await img.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
    return saved.uri;
  } catch {
    return uri; // küçültülemezse orijinali kullan
  }
}

/** Saklanan (göreli) fotoğraf yolunu bu kurulumdaki tam adrese çevirir. */
export function photoUrl(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (stored.includes('://')) return stored; // cups dışında kalmış eski adres
  try {
    return new File(Paths.document, stored).uri;
  } catch {
    return null; // dosya sistemi kullanılamıyorsa fotoğrafsız göster, ekran çökmesin
  }
}

/** Fotoğraf dosyasını ve küçük kopyasını siler (kayıt silindi/değişti ya da düzenleme kaydedilemedi). */
export function discardPhoto(stored: string) {
  try {
    if (stored.includes('://')) return;
    const f = new File(Paths.document, stored);
    if (f.exists) f.delete();
    const t = new File(Paths.document, thumbPath(stored));
    if (t.exists) t.delete();
  } catch {
    // fotoğraf silinemese de kayıt silinmiş olur
  }
}

/** Tüm fotoğraflar ve önbellekteki geçici kopyalar ("Verilerimi sil"). */
export function deleteAllPhotoFiles() {
    try {
      const dir = new Directory(Paths.document, 'cups');
      if (dir.exists) dir.delete();
    } catch {
      // fotoğraf klasörü silinemese de veriler silinmiş olur
    }
    // Önbellekteki dışa aktarma dosyaları ve geçici fotoğraflar; kamera, galeri ve kahve kontrolünün
    // önbellek klasörlerindeki kopyalar da (Camera, ImagePicker, ImageManipulator)
    try {
      for (const item of Paths.cache.list()) {
        if (item instanceof File && (item.name.startsWith('cupped-yedek-') || /\.(jpe?g|png|heic)$/i.test(item.name))) item.delete();
        else if (item instanceof Directory && /^(Camera|ImagePicker|ImageManipulator)$/.test(item.name)) item.delete();
      }
    } catch {
      // önbellek temizlenemese de veriler silinmiş olur
    }
}
