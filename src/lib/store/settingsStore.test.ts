import { beforeEach, describe, expect, it, vi } from 'vitest';

// Ayar deposu: bir kez yükleme, eşzamanlı çağrılar, güncelleme ve dinleyiciler.
const mem = new Map<string, string>();
let reads = 0;
vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, Appearance: { setColorScheme: () => {}, getColorScheme: () => 'light' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      reads++;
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
});

describe('ayar deposu', () => {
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
