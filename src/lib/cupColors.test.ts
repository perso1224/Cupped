import { beforeEach, expect, it, vi } from 'vitest';
import { photoSquare } from './coffeeCheckRunner';
import { loadColorCache, readColorLater, readMissingColors } from './cupColors';

const disk = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => disk.get(k) ?? null,
    setItem: async (k: string, v: string) => void disk.set(k, v),
    removeItem: async (k: string) => void disk.delete(k),
  },
}));
vi.mock('./coffeeCheckRunner', () => ({ photoSquare: vi.fn() }));
const cups = vi.hoisted(() => ({ list: null as { id: string; photoUri: string | null; photoCheck: string }[] | null }));
vi.mock('./storage', () => ({ thumbUrl: (s: string) => s, cachedEntries: () => cups.list }));

beforeEach(() => {
  disk.clear();
  cups.list = null;
});
const uris = Array.from({ length: 50 }, (_, i) => `cups/${i}.jpg`);

it('her fotoğraf bir kez okunur; seçilemeyen de hatırlanır, okuma hatası hatırlanmaz', async () => {
  const read = vi.fn(async (u: string) => (u === uris[1] ? null : u === uris[2] ? undefined : '#603010'));
  let last: Record<string, string | null> = {};
  await readMissingColors(uris, (c) => (last = c), () => false, read);
  expect(read).toHaveBeenCalledTimes(50);
  expect(Object.keys(last)).toHaveLength(50); // hata da "bakıldı" sayılır: ekran sonsuza dek beklemez
  await readMissingColors(uris, () => {}, () => false, read);
  expect(read).toHaveBeenCalledTimes(51); // yalnız hatalı olan yeniden
});

it('ekran kapanınca durur, okunanlar saklanır', async () => {
  let n = 0;
  await readMissingColors(uris, () => {}, () => n > 5, async () => (n++, '#603010'));
  expect(n).toBe(6);
  expect(Object.keys(await loadColorCache())).toHaveLength(5);
});

it('bozuk önbellek yok sayılır', async () => {
  disk.set('cupped.cupColors.v1', '{"a":"kırmızı","b":"#112233","c":null');
  expect(await loadColorCache()).toEqual({});
  disk.set('cupped.cupColors.v1', '{"a":"kırmızı","b":"#112233","c":null}');
  expect(await loadColorCache()).toEqual({ b: '#112233', c: null });
});

it('aynı anda okunan iki fincanın rengi birbirini silmez', async () => {
  let release = () => {};
  const slow = readMissingColors(['cups/a.jpg'], () => {}, () => false, () => new Promise((r) => (release = () => r('#603010'))));
  await readMissingColors(['cups/b.jpg'], () => {}, () => false, async () => '#112233');
  release();
  await slow;
  expect(await loadColorCache()).toEqual({ 'cups/a.jpg': '#603010', 'cups/b.jpg': '#112233' });
});

it('kayıttan sonra: gecikmeli okur, hata sessizdir, "kahveye benzemiyor" denen fotoğraf okunmaz', async () => {
  vi.useFakeTimers();
  vi.mocked(photoSquare).mockRejectedValue(new Error('dosya yok'));
  cups.list = [
    { id: 'x', photoUri: 'cups/x.jpg', photoCheck: 'unsure' },
    { id: 'tek', photoUri: null, photoCheck: 'skipped' }, // "Her zamanki" ile eklenen fincan
    { id: 'silinen', photoUri: 'cups/s.jpg', photoCheck: 'coffee' },
    { id: 'y', photoUri: 'cups/y.jpg', photoCheck: 'coffee' },
  ];
  for (const id of ['x', 'tek', 'yok', 'silinen', 'y']) readColorLater(id);
  expect(vi.getTimerCount()).toBe(2);
  cups.list = cups.list.filter((e) => e.id !== 'silinen'); // süre dolmadan silindi
  await vi.advanceTimersByTimeAsync(5000);
  expect(photoSquare).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(5000);
  expect(photoSquare).toHaveBeenCalledTimes(1);
  vi.useRealTimers();
  expect(await loadColorCache()).toEqual({});
});
