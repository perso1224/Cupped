import { beforeEach, describe, expect, it, vi } from 'vitest';

// Anket cevapları girişe kadar bekler; ipucu turu bayrağı. Bellek içi AsyncStorage.
const mem = new Map<string, string>();
let fail = false;
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      if (fail) throw new Error('disk');
      return mem.get(k) ?? null;
    },
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));

async function fresh() {
  vi.resetModules();
  return import('./survey');
}

beforeEach(() => {
  mem.clear();
  fail = false;
});

describe('anket', () => {
  it('kayıtlı anket yoksa null; kaydedilen geri okunur ve silinebilir', async () => {
    const s = await fresh();
    expect(await s.loadSurvey()).toBeNull();
    await s.setSurvey({ skip: true });
    expect(JSON.parse(mem.get('cupped.survey.v1')!)).toEqual({ skip: true });
    const again = await fresh();
    expect(await again.loadSurvey()).toEqual({ skip: true });
    await again.setSurvey(null);
    expect(mem.has('cupped.survey.v1')).toBe(false);
  });

  it('bozuk ya da tanınmayan kayıt null sayılır; okuma hatası çökertmez', async () => {
    mem.set('cupped.survey.v1', '{"foo":1}');
    expect(await (await fresh()).loadSurvey()).toBeNull();
    mem.set('cupped.survey.v1', 'bozuk{');
    expect(await (await fresh()).loadSurvey()).toBeNull();
    fail = true;
    expect(await (await fresh()).loadSurvey()).toBeNull();
  });

  it('resetSurveyCache bellekteki kopyayı sıfırlar', async () => {
    const s = await fresh();
    await s.setSurvey({ skip: true });
    s.resetSurveyCache();
    // Bellek sıfırlandı: tekrar okumaya gerek kalmadan null
    expect(await s.loadSurvey()).toBeNull();
  });
});

describe('ipucu turu', () => {
  it('bekleyen tur bayrağı açılır, kapanır; okuma hatasında false', async () => {
    const s = await fresh();
    expect(await s.isTourPending()).toBe(false);
    await s.setTourPending(true);
    expect(await s.isTourPending()).toBe(true);
    await s.setTourPending(false);
    expect(await s.isTourPending()).toBe(false);
    fail = true;
    expect(await s.isTourPending()).toBe(false);
  });
});
