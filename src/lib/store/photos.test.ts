import { beforeEach, describe, expect, it, vi } from 'vitest';

// Bellek içi dosya sistemi: uri -> bayt sayısı
const fs = vi.hoisted(() => ({ files: new Map<string, number>(), dirs: new Set<string>(), deleteThrows: new Set<string>() }));

vi.mock('expo-file-system', () => {
  const join = (parts: unknown[]) =>
    parts
      .map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri).replace(/\/+$/, ''))
      .join('/');
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get name() {
      return this.uri.split('/').pop()!;
    }
    get exists() {
      return fs.files.has(this.uri);
    }
    get size() {
      return fs.files.get(this.uri) ?? 0;
    }
    async arrayBuffer() {
      return new ArrayBuffer(this.size);
    }
    async copy(dest: File) {
      fs.files.set(dest.uri, this.size);
    }
    moveSync(dest: File) {
      fs.files.set(dest.uri, this.size);
      fs.files.delete(this.uri);
    }
    delete() {
      if (fs.deleteThrows.has(this.uri)) throw new Error('kilitli');
      fs.files.delete(this.uri);
    }
  }
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get name() {
      return this.uri.split('/').pop()!;
    }
    get exists() {
      return fs.dirs.has(this.uri);
    }
    create() {
      fs.dirs.add(this.uri);
    }
    delete() {
      fs.dirs.delete(this.uri);
      for (const k of [...fs.files.keys()]) if (k.startsWith(this.uri + '/')) fs.files.delete(k);
    }
  }
  return { File, Directory, Paths: { document: { uri: 'file:///doc' }, cache: { uri: 'file:///cache', list: () => [...fs.dirs].filter((d) => d.startsWith('file:///cache/')).map((d) => new Directory(d)) } } };
});

// ImageManipulator: width verilen genişlik; saveAsync yeni bir geçici dosya üretir, boyutu `sizes` kuyruğundan
const manip = vi.hoisted(() => ({
  width: 4000,
  sizes: [] as number[],
  fail: false,
  n: 0,
  resizes: [] as number[],
}));
vi.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: (_uri: string) => ({
      resize: ({ width }: { width: number }) => {
        manip.resizes.push(width);
        return ctx;
      },
      renderAsync: async () => {
        if (manip.fail) throw new Error('çözülemedi');
        return {
          width: manip.width,
          release: () => {},
          saveAsync: async () => {
            const uri = `file:///cache/out${++manip.n}.jpg`;
            fs.files.set(uri, manip.sizes.shift() ?? 100);
            return { uri };
          },
        };
      },
    }),
  },
}));
const ctx: { resize: (o: { width: number }) => unknown; renderAsync: () => Promise<unknown> } = {} as never;

const photos = await import('./photos');
// ctx, manipulate() ile aynı nesneyi paylaşsın
{
  const m = (await import('expo-image-manipulator')).ImageManipulator.manipulate('x') as unknown as typeof ctx;
  ctx.resize = m.resize;
  ctx.renderAsync = m.renderAsync;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  fs.files.clear();
  fs.dirs.clear();
  fs.deleteThrows.clear();
  manip.width = 4000;
  manip.sizes = [];
  manip.fail = false;
  manip.n = 0;
  manip.resizes = [];
});

describe('photoUrl / photoFile', () => {
  it('boşsa null, tam adres aynen, göreli yol belge klasörüne çevrilir', () => {
    expect(photos.photoUrl(null)).toBeNull();
    expect(photos.photoUrl('')).toBeNull();
    expect(photos.photoUrl('https://x/y.jpg')).toBe('https://x/y.jpg');
    expect(photos.photoUrl('cups/a.jpg')).toBe('file:///doc/cups/a.jpg');
    expect(photos.photoFile('cups/a.jpg').uri).toBe('file:///doc/cups/a.jpg');
  });
});

describe('persistPhoto', () => {
  it('göreli yol döner, klasörü oluşturur, dosyayı kopyalar ve geçici küçültülmüş kopyayı siler', async () => {
    fs.files.set('file:///tmp/cam.jpg', 5000);
    const stored = await photos.persistPhoto('file:///tmp/cam.jpg', 'abc');
    expect(stored).toBe('cups/abc.jpg');
    expect(fs.dirs.has('file:///doc/cups')).toBe(true);
    expect(fs.files.has('file:///doc/cups/abc.jpg')).toBe(true);
    // küçültme: genişlik 4000 > 1080 -> yeniden boyutlandı; çıktı geçici dosya silindi
    expect(manip.resizes).toContain(1080);
    expect(fs.files.has('file:///cache/out1.jpg') || fs.files.has('file:///cache/out2.jpg')).toBe(false);
    expect(fs.files.has('file:///tmp/cam.jpg')).toBe(true); // orijinale dokunulmaz
  });

  it('düzenlemede sürüm adı kullanılır ve aynı adlı eski dosya silinir', async () => {
    fs.files.set('file:///tmp/cam.jpg', 5000);
    fs.dirs.add('file:///doc/cups');
    fs.files.set('file:///doc/cups/abc-v2.jpg', 1);
    const stored = await photos.persistPhoto('file:///tmp/cam.jpg', 'abc', { version: 'v2', width: 800 });
    expect(stored).toBe('cups/abc-v2.jpg');
    expect(fs.files.get('file:///doc/cups/abc-v2.jpg')).not.toBe(1);
    expect(manip.resizes.filter((w) => w !== 240)).toEqual([]); // 800 <= 1080: yeniden boyutlandırma yok
  });

  it('preparedPhoto küçültülmüş kopyayı verir (kahve kontrolü orijinali ikinci kez çözmesin)', async () => {
    fs.files.set('file:///tmp/cam2.jpg', 5000);
    photos.prepareShrink('file:///tmp/cam2.jpg');
    expect(await photos.preparedPhoto('file:///tmp/cam2.jpg')).not.toBe('file:///tmp/cam2.jpg');
    expect(await photos.preparedPhoto('file:///tmp/none.jpg')).toBe('file:///tmp/none.jpg');
  });

  it('küçültme başarısız olursa orijinal kopyalanır ve silinmez', async () => {
    manip.fail = true;
    fs.files.set('file:///tmp/cam.jpg', 5000);
    const stored = await photos.persistPhoto('file:///tmp/cam.jpg', 'x1');
    expect(stored).toBe('cups/x1.jpg');
    expect(fs.files.get('file:///doc/cups/x1.jpg')).toBe(5000);
    expect(fs.files.has('file:///tmp/cam.jpg')).toBe(true);
  });

  it('kaynak yoksa kopyalama hatası fırlatılır... (sahte kopya: kaynak boyutu 0 ile yine yazar)', async () => {
    // Gerçek expo-file-system kaynak yoksa fırlatır; burada sahte davranışı taklit ediyoruz
    const { File } = await import('expo-file-system');
    vi.spyOn(File.prototype, 'copy').mockRejectedValueOnce(new Error('yok'));
    manip.fail = true;
    await expect(photos.persistPhoto('file:///tmp/none.jpg', 'z')).rejects.toThrow('yok');
  });
});

describe('prepareShrink', () => {
  it('önceden hazırlanan küçültme persistPhoto tarafından yeniden kullanılır', async () => {
    fs.files.set('file:///tmp/p.jpg', 5000);
    photos.prepareShrink('file:///tmp/p.jpg');
    photos.prepareShrink('file:///tmp/p.jpg'); // ikinci çağrı yeni iş başlatmaz
    await flush();
    const saves = manip.n;
    expect(saves).toBe(1);
    await photos.persistPhoto('file:///tmp/p.jpg', 'p');
    await flush();
    expect(manip.n).toBe(2); // yalnız küçük kopya üretildi, yeniden küçültme yok
    // hazır kayıt tüketildi: ikinci persist yeniden küçültür (+ küçük kopya)
    await photos.persistPhoto('file:///tmp/p.jpg', 'p2');
    await flush();
    expect(manip.n).toBe(4);
  });
});

describe('discardPhoto', () => {
  it('fotoğrafı ve küçük kopyasını siler', () => {
    fs.files.set('file:///doc/cups/a.jpg', 1);
    fs.files.set('file:///doc/cups/thumbs/a.jpg', 1);
    photos.discardPhoto('cups/a.jpg');
    expect(fs.files.size).toBe(0);
  });
  it('tam adrese dokunmaz, silme hatasını yutar', () => {
    fs.files.set('file:///doc/cups/a.jpg', 1);
    photos.discardPhoto('https://x/a.jpg');
    expect(fs.files.size).toBe(1);
    fs.deleteThrows.add('file:///doc/cups/a.jpg');
    expect(() => photos.discardPhoto('cups/a.jpg')).not.toThrow();
  });
});

describe('copyPhotosForShare', () => {
  it('kopyalar çıkıştaki silmeden sağ çıkar, 2 dk sonra silinir; eski kalıntı temizlenir', async () => {
    vi.useFakeTimers();
    fs.files.set('file:///doc/cups/a.jpg', 5);
    fs.dirs.add('file:///doc/cups');
    fs.dirs.add('file:///cache/cupped-paylas-1000');
    const { uris, release } = await photos.copyPhotosForShare(['cups/a.jpg']);
    expect(fs.dirs.has('file:///cache/cupped-paylas-1000')).toBe(false);
    photos.deleteAllPhotoFiles();
    expect(fs.files.has('file:///doc/cups/a.jpg')).toBe(false);
    expect(fs.files.has(uris[0])).toBe(true);
    release();
    vi.advanceTimersByTime(120000);
    expect(fs.files.has(uris[0])).toBe(false);
    vi.useRealTimers();
  });
});

describe('photoBytesForUpload', () => {
  it('dosya yoksa null', async () => {
    expect(await photos.photoBytesForUpload('cups/yok.jpg', 1000)).toBeNull();
  });
  it('hesaba 720 piksellik kopya gider; geçici kopya silinir, telefondaki dosyaya dokunulmaz', async () => {
    manip.width = 1080;
    fs.files.set('file:///doc/cups/a.jpg', 500);
    manip.sizes = [220];
    const b = await photos.photoBytesForUpload('cups/a.jpg', 1000);
    expect(b?.byteLength).toBe(220);
    expect(manip.resizes).toEqual([720]);
    expect(fs.files.get('file:///doc/cups/a.jpg')).toBe(500);
    expect(fs.files.has('file:///cache/out1.jpg')).toBe(false);
  });
  it('zaten küçük fotoğraf büyütülmez; yeniden sıkıştırma büyütürse orijinal gider', async () => {
    manip.width = 600;
    fs.files.set('file:///doc/cups/s.jpg', 90);
    manip.sizes = [120];
    expect((await photos.photoBytesForUpload('cups/s.jpg', 1000))?.byteLength).toBe(90);
    expect(manip.resizes).toEqual([]);
  });
  it('ilk kopya sığmazsa daha sıkı dener, hiçbiri sığmazsa ve orijinal de büyükse null', async () => {
    manip.width = 4000;
    fs.files.set('file:///doc/cups/big.jpg', 900);
    manip.sizes = [500, 90];
    expect((await photos.photoBytesForUpload('cups/big.jpg', 100))?.byteLength).toBe(90);
    manip.sizes = [500, 400];
    expect(await photos.photoBytesForUpload('cups/big.jpg', 100)).toBeNull();
  });
  it('küçültme hata verirse sınır içindeki orijinal gider (eşitleme durmaz), büyükse null', async () => {
    manip.fail = true;
    fs.files.set('file:///doc/cups/o.jpg', 50);
    expect((await photos.photoBytesForUpload('cups/o.jpg', 100))?.byteLength).toBe(50);
    fs.files.set('file:///doc/cups/big.jpg', 900);
    expect(await photos.photoBytesForUpload('cups/big.jpg', 100)).toBeNull();
  });
});

describe('thumbUrl / küçük kopya', () => {
  it('boş ve cups dışı yollar photoUrl gibi davranır', () => {
    expect(photos.thumbUrl(null)).toBeNull();
    expect(photos.thumbUrl('https://x/a.jpg')).toBe('https://x/a.jpg');
    expect(photos.thumbUrl('other/a.jpg')).toBe('file:///doc/other/a.jpg');
  });
  it('küçük kopya varsa onu, yoksa tam boyu verir ve arka planda üretir', async () => {
    fs.files.set('file:///doc/cups/a.jpg', 1000);
    expect(photos.thumbUrl('cups/a.jpg')).toBe('file:///doc/cups/a.jpg');
    await flush();
    await flush();
    expect(fs.files.has('file:///doc/cups/thumbs/a.jpg')).toBe(true);
    expect(photos.thumbUrl('cups/a.jpg')).toBe('file:///doc/cups/thumbs/a.jpg');
  });
  it('preparePhotoThumb kaynak yoksa sessizce biter', async () => {
    await expect(photos.preparePhotoThumb('cups/none.jpg')).resolves.toBeUndefined();
    expect(fs.files.size).toBe(0);
  });
});

describe('photoTarget / deleteAllPhotoFiles', () => {
  it('photoTarget klasörü hazırlar ve dosyayı verir', () => {
    const f = photos.photoTarget('cups/n.jpg');
    expect(f.uri).toBe('file:///doc/cups/n.jpg');
    expect(fs.dirs.has('file:///doc/cups')).toBe(true);
  });
  it('deleteAllPhotoFiles cups klasörünü kaldırır', () => {
    fs.dirs.add('file:///doc/cups');
    fs.files.set('file:///doc/cups/a.jpg', 1);
    photos.deleteAllPhotoFiles();
    expect(fs.dirs.has('file:///doc/cups')).toBe(false);
    expect(fs.files.size).toBe(0);
  });
});
