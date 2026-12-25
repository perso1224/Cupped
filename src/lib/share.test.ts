// @ts-expect-error node tipleri kurulu değil (yalnız test ortamında Node)
import { createRequire } from 'node:module';
import { afterAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

const rn = vi.hoisted(() => ({
  Platform: { OS: 'ios' as string },
  Alert: { alert: vi.fn() },
  Linking: { canOpenURL: vi.fn(async () => false) },
  PixelRatio: { get: () => 2 },
  Share: { share: vi.fn(), sharedAction: 'sharedAction' },
}));
vi.mock('react-native', () => rn);
const shot = vi.hoisted(() => ({ captureRef: vi.fn(), releaseCapture: vi.fn() }));
vi.mock('react-native-view-shot', () => shot);
const sharing = vi.hoisted(() => ({ shareAsync: vi.fn() }));
vi.mock('expo-sharing', () => sharing);
const rnShare = vi.hoisted(() => ({
  default: { shareSingle: vi.fn(), isPackageInstalled: vi.fn() },
  Social: { InstagramStories: 'instagramstories' },
}));
vi.mock('react-native-share', () => rnShare);
// share.ts react-native-share'i require() ile yükler (vi.mock bunu yakalamaz): Module._load'a takılıp sahteyi veriyoruz
const nodeModule = createRequire(import.meta.url)('node:module') as { _load: (req: string, ...rest: unknown[]) => unknown };
const realLoad = nodeModule._load;
nodeModule._load = function (this: unknown, req: string, ...rest: unknown[]) {
  if (req === 'react-native-share') return rnShare;
  return realLoad.call(this, req, ...rest);
};
const brand = vi.hoisted(() => ({ appId: 'ig-app' }));
vi.mock('../config/brand', () => ({
  BRAND: { storeUrl: 'https://store' },
  INSTAGRAM: {
    get appId() {
      return brand.appId;
    },
  },
}));
vi.mock('../theme', () => ({ colors: { bg: '#111' } }));
vi.mock('../i18n/tr', () => ({
  tr: {
    imageShareMessage: (u: string) => `msg ${u}`,
    result: { shareWhere: 'where', shareInstagramStory: 'story', shareOtherApps: 'other', shareCancel: 'cancel' },
  },
}));
const store = vi.hoisted(() => ({ recordShare: vi.fn(async () => ({})), bumpCounter: vi.fn(async () => {}), photoFile: (p: string) => ({ uri: `file:///doc/${p}` }), copyPhotosForShare: vi.fn() }));
vi.mock('./storage', () => store);

const { shareViewAsImage, shareViewSafely, shareFile, sharePhotosToKeep, instagramStoryAvailable, STORY_PX } = await import('./share');

type Btn = { text: string; onPress: () => void };
/** Alert.alert'te verilen düğmeye basar. */
function pick(text: string) {
  rn.Alert.alert.mockImplementation((_t: string, _m: unknown, buttons: Btn[]) => buttons.find((b) => b.text === text)!.onPress());
}

beforeEach(() => {
  vi.clearAllMocks();
  rn.Platform.OS = 'ios';
  brand.appId = 'ig-app';
  shot.captureRef.mockResolvedValue('/tmp/card.jpg');
  rn.Share.share.mockResolvedValue({ action: 'sharedAction', activityType: 'com.apple.UIKit.activity.Message' });
  sharing.shareAsync.mockResolvedValue(undefined);
  rn.Linking.canOpenURL.mockResolvedValue(false);
  rnShare.default.isPackageInstalled.mockResolvedValue({ isInstalled: false });
  rnShare.default.shareSingle.mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());
afterAll(() => {
  nodeModule._load = realLoad;
});

describe('instagramStoryAvailable', () => {
  it('kimlik yoksa ya da web ise false', async () => {
    brand.appId = '';
    expect(await instagramStoryAvailable()).toBe(false);
    brand.appId = 'x';
    rn.Platform.OS = 'web';
    expect(await instagramStoryAvailable()).toBe(false);
  });
  it('iOS: canOpenURL, Android: paket yüklü mü', async () => {
    rn.Linking.canOpenURL.mockResolvedValue(true);
    expect(await instagramStoryAvailable()).toBe(true);
    rn.Platform.OS = 'android';
    expect(await instagramStoryAvailable()).toBe(false);
    rnShare.default.isPackageInstalled.mockResolvedValue({ isInstalled: true });
    expect(await instagramStoryAvailable()).toBe(true);
  });
  it('sorgu hata verirse false', async () => {
    rn.Linking.canOpenURL.mockRejectedValue(new Error('x'));
    expect(await instagramStoryAvailable()).toBe(false);
  });
});

describe('sharePhotosToKeep', () => {
  it('iOS: sırayla, reklam metni olmadan; sayfa kapatılınca durur', async () => {
    await sharePhotosToKeep(['cups/a.jpg', 'cups/b.jpg']);
    expect(rn.Share.share.mock.calls).toEqual([[{ url: 'file:///doc/cups/a.jpg' }], [{ url: 'file:///doc/cups/b.jpg' }]]);
    rn.Share.share.mockClear();
    rn.Share.share.mockResolvedValue({ action: 'dismissedAction' });
    await sharePhotosToKeep(['cups/a.jpg', 'cups/b.jpg']);
    expect(rn.Share.share).toHaveBeenCalledTimes(1);
    expect(store.recordShare).not.toHaveBeenCalled();
  });
  it('Android: asıl dosya değil kopyası paylaşılır; hata olsa da kopyalar bırakılır', async () => {
    rn.Platform.OS = 'android';
    const release = vi.fn();
    store.copyPhotosForShare.mockResolvedValue({ uris: ['file:///cache/1.jpg'], release });
    await sharePhotosToKeep(['cups/a.jpg']);
    expect(sharing.shareAsync).toHaveBeenCalledWith('file:///cache/1.jpg', { mimeType: 'image/jpeg' });
    sharing.shareAsync.mockRejectedValue(new Error('x'));
    await expect(sharePhotosToKeep(['cups/a.jpg'])).rejects.toThrow('x');
    expect(release).toHaveBeenCalledTimes(2);
  });
});

describe('shareViewAsImage', () => {
  it('Instagram yoksa paylaşım sayfası: tamamlandı sayılır ve ölçüm kaydedilir; iOS dosyayı hemen bırakır', async () => {
    const ok = await shareViewAsImage({ current: null }, 'cup', 'c1');
    expect(ok).toBe(true);
    const opts = shot.captureRef.mock.calls[0][1];
    expect(opts.width).toBe(STORY_PX.width / 2);
    expect(opts.height).toBe(STORY_PX.height / 2);
    expect(rn.Share.share).toHaveBeenCalledWith({ url: 'file:///tmp/card.jpg', message: 'msg https://store' });
    expect(store.recordShare).toHaveBeenCalledWith('cup', 'tap');
    expect(store.recordShare).toHaveBeenCalledWith('cup', 'completed', 'com.apple.UIKit.activity.Message', 'c1');
    expect(store.bumpCounter).toHaveBeenCalledWith('shares');
    expect(shot.releaseCapture).toHaveBeenCalledWith('/tmp/card.jpg');
  });

  it('iOS: sayfa kapatılırsa false, tamamlandı kaydı ve sayaç yok', async () => {
    rn.Share.share.mockResolvedValue({ action: 'dismissedAction' });
    expect(await shareViewAsImage({ current: null }, 'wrapped')).toBe(false);
    expect(store.recordShare).toHaveBeenCalledTimes(1);
    expect(store.bumpCounter).not.toHaveBeenCalled();
  });

  it('Android: expo-sharing kullanılır, dosya 120 sn sonra bırakılır', async () => {
    vi.useFakeTimers();
    rn.Platform.OS = 'android';
    shot.captureRef.mockResolvedValue('file:///tmp/a.jpg');
    const ok = await shareViewAsImage({ current: null }, 'cup');
    expect(ok).toBe(true);
    expect(sharing.shareAsync).toHaveBeenCalledWith('file:///tmp/a.jpg', { mimeType: 'image/jpeg' });
    // Android'de view-shot boyutu piksel okur: tam 1080x1920 istenir (ölçeğe bölünmez)
    expect(shot.captureRef.mock.calls[0][1]).toMatchObject({ width: STORY_PX.width, height: STORY_PX.height });
    expect(rn.Share.share).not.toHaveBeenCalled();
    expect(store.recordShare).toHaveBeenCalledWith('cup', 'completed', null, undefined);
    expect(shot.releaseCapture).not.toHaveBeenCalled();
    vi.advanceTimersByTime(119_000);
    expect(shot.releaseCapture).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(shot.releaseCapture).toHaveBeenCalledWith('file:///tmp/a.jpg');
  });

  it('Instagram varsa: iptal -> false, geçici dosya yine bırakılır', async () => {
    rn.Linking.canOpenURL.mockResolvedValue(true);
    pick('cancel');
    expect(await shareViewAsImage({ current: null }, 'cup')).toBe(false);
    expect(rn.Share.share).not.toHaveBeenCalled();
    expect(rnShare.default.shareSingle).not.toHaveBeenCalled();
    expect(shot.releaseCapture).toHaveBeenCalled();
  });

  it('Instagram varsa: "diğer uygulamalar" seçilirse paylaşım sayfası açılır', async () => {
    rn.Linking.canOpenURL.mockResolvedValue(true);
    pick('other');
    expect(await shareViewAsImage({ current: null }, 'cup')).toBe(true);
    expect(rn.Share.share).toHaveBeenCalled();
  });

  it('Instagram Hikayesi: başarı kaydedilir', async () => {
    rn.Linking.canOpenURL.mockResolvedValue(true);
    pick('story');
    expect(await shareViewAsImage({ current: null }, 'palateCard', 'c9')).toBe(true);
    expect(rnShare.default.shareSingle).toHaveBeenCalledWith(
      expect.objectContaining({ social: 'instagramstories', appId: 'ig-app', backgroundImage: 'file:///tmp/card.jpg', backgroundTopColor: '#111' }),
    );
    expect(store.recordShare).toHaveBeenCalledWith('palateCard', 'completed', 'instagram-stories', 'c9');
    expect(store.bumpCounter).toHaveBeenCalledWith('shares');
  });

  it('Instagram Hikayesi: "User did not share" hata değil, false döner', async () => {
    rn.Linking.canOpenURL.mockResolvedValue(true);
    pick('story');
    rnShare.default.shareSingle.mockRejectedValue(new Error('User did not share'));
    expect(await shareViewAsImage({ current: null }, 'cup')).toBe(false);
    expect(store.bumpCounter).not.toHaveBeenCalled();
    expect(store.recordShare).toHaveBeenCalledTimes(1);
  });

  it('Instagram Hikayesi: başka hata yukarı fırlatılır', async () => {
    rn.Linking.canOpenURL.mockResolvedValue(true);
    pick('story');
    rnShare.default.shareSingle.mockRejectedValue(new Error('boom'));
    await expect(shareViewAsImage({ current: null }, 'cup')).rejects.toThrow('boom');
    expect(shot.releaseCapture).toHaveBeenCalled();
  });

  it('ölçüm kaydı başarısız olsa da paylaşım engellenmez', async () => {
    store.recordShare.mockRejectedValue(new Error('disk'));
    store.bumpCounter.mockRejectedValue(new Error('disk'));
    expect(await shareViewAsImage({ current: null }, 'cup')).toBe(true);
  });
});

describe('shareViewSafely', () => {
  it("sonuçları 'shared' / 'cancelled' / 'error' olarak çevirir", async () => {
    expect(await shareViewSafely({ current: null }, 'cup')).toBe('shared');
    rn.Share.share.mockResolvedValue({ action: 'dismissedAction' });
    expect(await shareViewSafely({ current: null }, 'cup')).toBe('cancelled');
    rn.Share.share.mockRejectedValue(new Error('x'));
    expect(await shareViewSafely({ current: null }, 'cup')).toBe('error');
    shot.captureRef.mockRejectedValue(new Error('capture'));
    expect(await shareViewSafely({ current: null }, 'cup')).toBe('error');
  });
});

describe('shareFile', () => {
  it('iOS: dosya url ile, metinsiz paylaşılır', async () => {
    expect(await shareFile('/tmp/b.json')).toBe(true);
    expect(rn.Share.share).toHaveBeenCalledWith({ url: 'file:///tmp/b.json' });
  });
  it('Android: expo-sharing, file:// önekli yol aynen kalır', async () => {
    rn.Platform.OS = 'android';
    expect(await shareFile('file:///tmp/b.json', 'text/plain')).toBe(true);
    expect(sharing.shareAsync).toHaveBeenCalledWith('file:///tmp/b.json', { mimeType: 'text/plain' });
  });
});
