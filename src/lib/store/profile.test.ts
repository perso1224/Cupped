import { beforeEach, describe, expect, it, vi } from 'vitest';

// Profil okuma: anlık depolama hatası "profil yok" diye önbelleğe yazılmaz (anket yeniden açılıp profili ezmesin).
const mem = new Map<string, string>();
let failReads = 0;
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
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
  return import('./profile');
}

beforeEach(() => {
  mem.clear();
  failReads = 0;
});

describe('profil okuma', () => {
  it('ilk okuma hata verirse yeniden denenir ve kayıtlı profil bulunur', async () => {
    const p = await fresh();
    await p.saveProfile({ nickname: 'B' } as never);
    const q = await fresh();
    failReads = 1;
    expect(await q.loadProfile()).not.toBeNull();
  });
  it('okuma hep hata verirse null döner ama önbelleğe yazılmaz', async () => {
    const p = await fresh();
    await p.saveProfile({ nickname: 'B' } as never);
    const q = await fresh();
    failReads = 3;
    expect(await q.loadProfile()).toBeNull();
    expect(q.cachedProfile()).toBeUndefined();
    expect(await q.loadProfile()).not.toBeNull();
  });
});
