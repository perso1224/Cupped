import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// Gerçek depolama ve gerçek yazma kuyruğu; yalnız telefon modülleri sahte (usualSave.test.ts gibi)
const mem = new Map<string, string>();
vi.mock('react-native', () => ({ Platform: { OS: 'web' }, Appearance: { setColorScheme: () => {}, getColorScheme: () => 'light' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
    getAllKeys: async () => [...mem.keys()],
    multiRemove: async (ks: string[]) => ks.forEach((k) => mem.delete(k)),
  },
}));
vi.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));
vi.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));
vi.mock('./reminders', () => ({ refreshReminder: async () => {} }));
vi.mock('./coffeeCheckRunner', () => ({ photoSquare: vi.fn() }));

const s = await import('./storage');
const { createCup } = await import('./cupSave');
const { readMissingColors } = await import('./cupColors');
const KEY = 'cupped.cupColors.v1';
const form = { method: 'filter' as const, where: { kind: 'home' as const }, notes: [], origin: '', dose: '', water: '', grind: null, note: '', rating: null, when: 'now' as const, photo: null, photoWidth: undefined, photoCheck: null, openedAt: 0 };

async function cupWithPhoto(photoUri: string) {
  const r = await createCup(form);
  if (!r.ok) throw new Error('kayıt');
  await s.updateEntry({ ...(await s.getEntry(r.id))!, photoUri, photoCheck: 'coffee' });
  return r.id;
}
/** Rengi sonradan (`finish`) gelen okuma */
function slowRead(uri: string) {
  let finish = () => {};
  const done = readMissingColors([uri], () => {}, () => false, () => new Promise((r) => (finish = () => r('#603010'))));
  return { done, finish: () => finish() };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  await s.deleteAllData();
  mem.clear();
});
afterEach(() => mem.clear());

it('renk okunurken "Verilerimi sil" ya da çıkış: renk önbelleği geri yazılmaz', async () => {
  await cupWithPhoto('cups/a.jpg');
  const r = slowRead('cups/a.jpg');
  await tick();
  await s.deleteAllData(); // çıkış da bunu çağırır (auth.ts)
  r.finish();
  await r.done;
  expect(mem.has(KEY)).toBe(false);
});

it('renk silmeyle aynı anda biterse de önbellek geri yazılmaz', async () => {
  await cupWithPhoto('cups/a.jpg');
  const r = slowRead('cups/a.jpg');
  await tick();
  const wipe = s.deleteAllData();
  r.finish();
  await Promise.all([wipe, r.done]);
  expect(mem.has(KEY)).toBe(false);
});

it('renk okunurken fincan silinirse rengi saklanmaz; silinen eski fotoğrafların rengi de temizlenir', async () => {
  const a = await cupWithPhoto('cups/a.jpg');
  await cupWithPhoto('cups/b.jpg');
  await readMissingColors(['cups/b.jpg'], () => {}, () => false, async () => '#112233');
  const r = slowRead('cups/a.jpg');
  await tick();
  await s.deleteEntry(a);
  r.finish();
  await r.done;
  expect(JSON.parse(mem.get(KEY)!)).toEqual({ 'cups/b.jpg': '#112233' });
});

it('aynı anda biten iki okuma birbirinin rengini silmez', async () => {
  await cupWithPhoto('cups/a.jpg');
  await cupWithPhoto('cups/b.jpg');
  const a = slowRead('cups/a.jpg');
  const b = slowRead('cups/b.jpg');
  await tick();
  a.finish();
  b.finish();
  await Promise.all([a.done, b.done]);
  expect(JSON.parse(mem.get(KEY)!)).toEqual({ 'cups/a.jpg': '#603010', 'cups/b.jpg': '#603010' });
});
