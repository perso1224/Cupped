import { beforeEach, describe, expect, it, vi } from 'vitest';

// Hesap girişi/çıkışı: veri güvenliği kuralları (eşitlenmemiş veri varken çıkış yok, silme sırası). Her şey sahte.

const kv = new Map<string, string>();
const state = { os: 'ios' as string, session: null as unknown };

const sb = {
  auth: {
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signOut: vi.fn(),
    signInWithIdToken: vi.fn(),
  },
  rpc: vi.fn(),
  functions: { invoke: vi.fn() },
};
const resume = vi.fn();
const sync = {
  syncFresh: vi.fn(),
  hasUnsyncedCups: vi.fn(),
  phoneOnlyPhotos: vi.fn(),
  wipeRemoteData: vi.fn(),
  removeAllRemotePhotos: vi.fn(),
  abandonSync: vi.fn(),
  pauseSync: vi.fn(async () => resume),
  resetSyncState: vi.fn(async () => {}),
};
const deleteAllData = vi.fn();
const linkPurchasesUser = vi.fn();
const apple = { isAvailableAsync: vi.fn(), signInAsync: vi.fn() };
const gsi = { configure: vi.fn(), hasPlayServices: vi.fn(), signIn: vi.fn(), signOut: vi.fn() };

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return state.os;
    },
  },
}));
vi.mock('react', () => ({ useSyncExternalStore: vi.fn() }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { removeItem: async (k: string) => void kv.delete(k) },
}));
vi.mock('./supabase', () => ({ supabase: sb }));
vi.mock('./sync', () => sync);
vi.mock('./storage', () => ({ deleteAllData }));
vi.mock('./purchases', () => ({ linkPurchasesUser }));
vi.mock('expo-apple-authentication', () => ({
  ...apple,
  AppleAuthenticationScope: { EMAIL: 'EMAIL' },
}));
vi.mock('expo-crypto', () => ({
  randomUUID: () => 'nonce',
  digestStringAsync: async () => 'hashed',
  CryptoDigestAlgorithm: { SHA256: 'SHA256' },
}));
vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: gsi,
  isSuccessResponse: (r: { type?: string }) => r?.type === 'success',
}));
vi.mock('../config/brand', () => ({ ACCOUNT: { googleWebClientId: 'w', googleIosClientId: 'i' } }));

const session = (provider = 'google') => ({ user: { id: 'u1', app_metadata: { provider } } });
const cancelErr = () => Object.assign(new Error('x'), { code: 'ERR_REQUEST_CANCELED' });

let A: typeof import('./auth');

async function load(s: unknown = null) {
  vi.resetModules();
  sb.auth.getSession.mockResolvedValue({ data: { session: s } });
  A = await import('./auth');
  await new Promise((r) => setTimeout(r, 0)); // getSession().then(setSession)
}

beforeEach(() => {
  vi.clearAllMocks();
  kv.clear();
  kv.set('cupped.auth', 'tok');
  state.os = 'ios';
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
  sb.auth.signOut.mockResolvedValue({});
  sb.auth.signInWithIdToken.mockResolvedValue({ error: null });
  sb.auth.onAuthStateChange.mockReturnValue({ data: { subscription: {} } });
  sb.rpc.mockResolvedValue({ error: null });
  sync.syncFresh.mockResolvedValue('ok');
  sync.hasUnsyncedCups.mockResolvedValue(false);
  sync.phoneOnlyPhotos.mockResolvedValue([]);
  sync.wipeRemoteData.mockResolvedValue(true);
  sync.removeAllRemotePhotos.mockResolvedValue(true);
  deleteAllData.mockResolvedValue(undefined);
  gsi.signOut.mockResolvedValue(undefined);
  gsi.hasPlayServices.mockResolvedValue(true);
});

describe('signOut', () => {
  it('eşitleme hatasında çıkmaz ve veriyi silmez', async () => {
    await load(session());
    sync.syncFresh.mockResolvedValue('error');
    expect(await A.signOut()).toBe('syncFailed');
    expect(sb.auth.signOut).not.toHaveBeenCalled();
    expect(deleteAllData).not.toHaveBeenCalled();
  });

  it('girişliyken eşitleme oturumu okuyamazsa ("signedOut") çıkmaz ve veriyi silmez', async () => {
    await load(session());
    sync.syncFresh.mockResolvedValue('signedOut');
    expect(await A.signOut()).toBe('syncFailed');
    expect(deleteAllData).not.toHaveBeenCalled();
  });

  it('eşitlenmemiş fincan varsa çıkmaz ve veriyi silmez', async () => {
    await load(session());
    sync.hasUnsyncedCups.mockResolvedValue(true);
    expect(await A.signOut()).toBe('syncFailed');
    expect(sb.auth.signOut).not.toHaveBeenCalled();
    expect(deleteAllData).not.toHaveBeenCalled();
  });

  it('sunucunun almadığı fotoğraf varsa kabul edilmeden çıkmaz; kabul edilen liste yeterse çıkar', async () => {
    await load(session());
    sync.phoneOnlyPhotos.mockResolvedValue(['cups/a.jpg', 'cups/b.jpg']);
    expect(await A.signOut()).toBe('photosOnly');
    expect(await A.signOut(['cups/a.jpg'])).toBe('photosOnly');
    expect(sb.auth.signOut).not.toHaveBeenCalled();
    expect(deleteAllData).not.toHaveBeenCalled();
    expect(resume).toHaveBeenCalledTimes(2);
    expect(await A.signOut(['cups/a.jpg', 'cups/b.jpg'])).toBe('ok');
    expect(deleteAllData).toHaveBeenCalledTimes(1);
  });

  it('her şey eşitse çıkar, sonra telefon verisini siler', async () => {
    await load(session());
    expect(await A.signOut()).toBe('ok');
    expect(sb.auth.signOut).toHaveBeenCalledTimes(1);
    expect(deleteAllData).toHaveBeenCalledTimes(1);
    expect(sb.auth.signOut.mock.invocationCallOrder[0]).toBeLessThan(deleteAllData.mock.invocationCallOrder[0]);
  });
});

describe('forceSignOut', () => {
  it('eşitleme sonucuna bakmadan çıkar ve veriyi siler (signOut hata verse de)', async () => {
    await load(session());
    sb.auth.signOut.mockRejectedValue(new Error('net'));
    await A.forceSignOut();
    expect(sync.syncFresh).not.toHaveBeenCalled();
    expect(deleteAllData).toHaveBeenCalledTimes(1);
  });
});

describe('deleteAllDataEverywhere', () => {
  it('oturum açıkken uzak silme başarısızsa false; telefon verisi silinmez', async () => {
    await load(session());
    sync.wipeRemoteData.mockResolvedValue(false);
    expect(await A.deleteAllDataEverywhere()).toBe(false);
    expect(deleteAllData).not.toHaveBeenCalled();
    expect(sb.auth.signOut).not.toHaveBeenCalled();
    // Silme sırasında eşitleme durdurulur ve sonra yeniden açılır
    expect(sync.pauseSync).toHaveBeenCalled();
    expect(resume).toHaveBeenCalled();
  });

  it('oturum açıkken başarılıysa uzak + yerel silinir', async () => {
    await load(session());
    expect(await A.deleteAllDataEverywhere()).toBe(true);
    expect(sync.wipeRemoteData).toHaveBeenCalled();
    expect(deleteAllData).toHaveBeenCalledTimes(1);
  });

  it('oturum görünmese de uzak silme denenir (girişsizde true döner), yerel silinir', async () => {
    await load(null);
    expect(await A.deleteAllDataEverywhere()).toBe(true);
    expect(sync.wipeRemoteData).toHaveBeenCalled();
    expect(deleteAllData).toHaveBeenCalledTimes(1);
  });

  it('oturum görünmüyor ama aslında açık ve okunamıyorsa (internetsiz) yerel silinmez', async () => {
    await load(null);
    sync.wipeRemoteData.mockResolvedValue(false);
    expect(await A.deleteAllDataEverywhere()).toBe(false);
    expect(deleteAllData).not.toHaveBeenCalled();
  });
});

describe('deleteAccount', () => {
  it('oturum yoksa false', async () => {
    await load(null);
    expect(await A.deleteAccount()).toBe(false);
    expect(sb.rpc).not.toHaveBeenCalled();
    expect(deleteAllData).not.toHaveBeenCalled();
  });

  it('iOS + Apple kullanıcısı onayı iptal ederse cancelled; hiçbir şey silinmez', async () => {
    await load(session('apple'));
    apple.signInAsync.mockRejectedValue(cancelErr());
    expect(await A.deleteAccount()).toBe('cancelled');
    expect(sync.removeAllRemotePhotos).not.toHaveBeenCalled();
    expect(sb.rpc).not.toHaveBeenCalled();
    expect(deleteAllData).not.toHaveBeenCalled();
  });

  it('Apple jetonu iptal edilemese de silme sürer', async () => {
    await load(session('apple'));
    apple.signInAsync.mockResolvedValue({ authorizationCode: 'c' });
    sb.functions.invoke.mockResolvedValue({ data: { ok: false }, error: null });
    expect(await A.deleteAccount()).toBe(true);
    expect(sb.functions.invoke).toHaveBeenCalledWith('quick-function', { body: { code: 'c' } });
    expect(sb.rpc).toHaveBeenCalledWith('delete_my_account');
  });

  it('Android + Apple kullanıcısında Apple istemi gösterilmez', async () => {
    state.os = 'android';
    await load(session('apple'));
    expect(await A.deleteAccount()).toBe(true);
    expect(apple.signInAsync).not.toHaveBeenCalled();
  });

  it('fotoğraflar silinemezse false; rpc çağrılmaz, yerel veri kalır', async () => {
    await load(session());
    sync.removeAllRemotePhotos.mockResolvedValue(false);
    expect(await A.deleteAccount()).toBe(false);
    expect(sync.removeAllRemotePhotos).toHaveBeenCalledWith('u1');
    expect(sb.rpc).not.toHaveBeenCalled();
    expect(deleteAllData).not.toHaveBeenCalled();
  });

  it('rpc hatasında false; yerel veri kalır', async () => {
    await load(session());
    sb.rpc.mockResolvedValue({ error: { message: 'boom' } });
    expect(await A.deleteAccount()).toBe(false);
    expect(deleteAllData).not.toHaveBeenCalled();
    expect(kv.has('cupped.auth')).toBe(true);
    // Fotoğraflar silindi ama hesap kaldı: eşitleme kaydı sıfırlanır (fotoğraflar yeniden yüklensin), eşitleme yeniden açılır
    expect(sync.resetSyncState).toHaveBeenCalled();
    expect(resume).toHaveBeenCalled();
  });

  it('rpc istisnası da false döner', async () => {
    await load(session());
    sb.rpc.mockRejectedValue(new Error('net'));
    expect(await A.deleteAccount()).toBe(false);
    expect(deleteAllData).not.toHaveBeenCalled();
  });

  it('başarıda yerel veri ve oturum anahtarı silinir', async () => {
    await load(session());
    expect(await A.deleteAccount()).toBe(true);
    expect(sb.rpc).toHaveBeenCalledWith('delete_my_account');
    expect(deleteAllData).toHaveBeenCalledTimes(1);
    expect(kv.has('cupped.auth')).toBe(false);
  });
});

describe('silme bitmeden eşitleme açılmaz', () => {
  // Yoksa arada çalışan eşitleme yarı silinmiş telefonu "burada silindi" sanır ya da silinenleri geri yazar
  it.each(['signOut', 'deleteAllDataEverywhere', 'deleteAccount'] as const)('%s', async (fn) => {
    await load(session());
    let finish = () => {};
    deleteAllData.mockReturnValue(new Promise<void>((ok) => (finish = ok)));
    const run = A[fn]();
    await vi.waitFor(() => expect(deleteAllData).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(resume).not.toHaveBeenCalled();
    finish();
    await run;
    expect(resume).toHaveBeenCalledTimes(1);
    expect(gsi.signOut).toHaveBeenCalled(); // sonraki girişte Google hesabı yeniden sorulsun
  });
});

describe('oturum okuma', () => {
  it('internetsiz açılışta oturum 1,5 sn içinde okunamazsa "yok" sayılır, sonra gelince güncellenir', async () => {
    vi.useFakeTimers();
    try {
      vi.resetModules();
      sb.auth.getSession.mockReturnValue(new Promise(() => {}));
      A = await import('./auth');
      expect(A.currentSession()).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1500);
      expect(A.currentSession()).toBeNull();
      sb.auth.onAuthStateChange.mock.calls[0][0]('SIGNED_IN', session());
      expect(A.currentSession()?.user.id).toBe('u1');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('signInWithApple', () => {
  beforeEach(() => load(null));

  it('Apple özetlenmiş, Supabase ham nonce alır', async () => {
    apple.signInAsync.mockResolvedValue({ identityToken: 'tok' });
    expect(await A.signInWithApple()).toBe('ok');
    expect(apple.signInAsync).toHaveBeenCalledWith(expect.objectContaining({ nonce: 'hashed' }));
    expect(sb.auth.signInWithIdToken).toHaveBeenCalledWith({ provider: 'apple', token: 'tok', nonce: 'nonce' });
  });

  it('vazgeçme cancelled, belgesiz yanıt error', async () => {
    apple.signInAsync.mockRejectedValue(cancelErr());
    expect(await A.signInWithApple()).toBe('cancelled');
    apple.signInAsync.mockResolvedValue({ identityToken: null });
    expect(await A.signInWithApple()).toBe('error');
    expect(sb.auth.signInWithIdToken).not.toHaveBeenCalled();
  });
});

describe('signInWithGoogle', () => {
  beforeEach(() => load(null));

  it('web: unavailable', async () => {
    state.os = 'web';
    expect(await A.signInWithGoogle()).toBe('unavailable');
  });

  it('başarılı yanıt: ok', async () => {
    gsi.signIn.mockResolvedValue({ type: 'success', data: { idToken: 'tok' } });
    expect(await A.signInWithGoogle()).toBe('ok');
    expect(sb.auth.signInWithIdToken).toHaveBeenCalledWith({ provider: 'google', token: 'tok' });
  });

  it('success olmayan yanıt: cancelled', async () => {
    gsi.signIn.mockResolvedValue({ type: 'cancelled', data: null });
    expect(await A.signInWithGoogle()).toBe('cancelled');
  });

  it.each(['SIGN_IN_CANCELLED', '-5', '12501'])('iptal kodu %s: cancelled', async (code) => {
    gsi.signIn.mockRejectedValue(Object.assign(new Error('x'), { code }));
    expect(await A.signInWithGoogle()).toBe('cancelled');
  });

  it('idToken yoksa error', async () => {
    gsi.signIn.mockResolvedValue({ type: 'success', data: { idToken: null } });
    expect(await A.signInWithGoogle()).toBe('error');
    expect(sb.auth.signInWithIdToken).not.toHaveBeenCalled();
  });

  it('Supabase hatası ve bilinmeyen istisna: error', async () => {
    gsi.signIn.mockResolvedValue({ type: 'success', data: { idToken: 't' } });
    sb.auth.signInWithIdToken.mockResolvedValue({ error: { message: 'x' } });
    expect(await A.signInWithGoogle()).toBe('error');
    gsi.signIn.mockRejectedValue(new Error('other'));
    expect(await A.signInWithGoogle()).toBe('error');
  });
});
