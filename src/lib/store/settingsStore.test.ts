import { beforeEach, describe, expect, it, vi } from 'vitest';

// Ayar deposu: bir kez yükleme, eşzamanlı çağrılar, güncelleme ve dinleyiciler.
const mem = new Map<string, string>();
let reads = 0;
let failReads = 0;
vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, Appearance: { setColorScheme: () => {}, getColorScheme: () => 'light' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      reads++;
      if (failReads > 0) {
        failReads--;
        throw new Error('busy');
      }
      return mem.get(k) ?? null;
    },
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));

async function fresh() {
  vi.resetModules();
  return import('./settingsStore');
}

beforeEach(() => {
  mem.clear();
  reads = 0;
  failReads = 0;
});

describe('ayar deposu', () => {
  it('okuma hep hata verirse değişiklik kayıtlı ayarların üzerine yazılmaz', async () => {
    mem.set('cupped.settings.v1', JSON.stringify({ reminderHour: 7, notifyWeekly: false }));
    const s = await fresh();
    failReads = 6; // açılış okuması ve güncellemedeki yeniden okuma (3'er deneme) başarısız
    await s.loadSettings();
    await expect(s.updateSettings({ haptics: false } as never)).rejects.toThrow();
    expect(JSON.parse(mem.get('cupped.settings.v1')!).reminderHour).toBe(7);
    const next = await s.updateSettings({ notifyMonthly: false });
    expect(next.reminderHour).toBe(7);
    expect(next.notifyWeekly).toBe(false);
  });

  it('aynı anda gelen yüklemeler diski bir kez okur', async () => {
    const s = await fresh();
    const [a, b] = await Promise.all([s.loadSettings(), s.loadSettings()]);
    expect(a).toBe(b);
    expect(reads).toBe(1);
    expect(await s.settingsAreDefault()).toBe(true);
  });

  it('güncelleme diske yazılır, dinleyicilere duyurulur ve varsayılan olmaktan çıkar', async () => {
    const s = await fresh();
    const seen: unknown[] = [];
    const off = s.subscribeSettings((x) => seen.push(x));
    const next = await s.updateSettings({ notifyWeekly: false });
    expect(next.notifyWeekly).toBe(false);
    expect(JSON.parse(mem.get('cupped.settings.v1')!).notifyWeekly).toBe(false);
    expect(s.cachedSettings().notifyWeekly).toBe(false);
    expect(seen.length).toBeGreaterThan(0);
    expect(await s.settingsAreDefault()).toBe(false);
    off();
  });

  it('bozuk kayıt varsayılanlara döner', async () => {
    mem.set('cupped.settings.v1', 'bozuk{');
    const s = await fresh();
    expect(await s.settingsAreDefault()).toBe(true);
  });
});
