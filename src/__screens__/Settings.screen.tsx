/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { tr } from '../i18n/tr';

// Ayarlar: hesapsız kullanıcı. Saklama (ayar/tema) gerçek, yalnız telefon modülleri ve hesap sahte.
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { router: { push: (p: string) => mockPush(p), back: () => {}, replace: () => {} }, useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});
jest.mock('expo-updates', () => ({ reloadAsync: async () => {}, checkForUpdateAsync: async () => ({ isAvailable: false }) }));
const mockBlocked = { value: false };
jest.mock('../lib/reminders', () => ({
  cancelReminders: async () => {},
  ensureNotificationPermission: async () => true,
  notificationPermission: async () => (mockBlocked.value ? 'blocked' : 'ok'),
  refreshReminder: async () => {},
  setReminderEnabled: async () => true,
}));
const mockSession: { value: unknown } = { value: null };
const mockSignOut = jest.fn(async (_accepted?: string[]): Promise<string> => 'ok');
const mockForceSignOut = jest.fn(async () => {});
jest.mock('../lib/auth', () => ({
  useSession: () => mockSession.value,
  currentSession: () => mockSession.value,
  deleteAccount: async () => {},
  deleteAllDataEverywhere: async () => {},
  forceSignOut: () => mockForceSignOut(),
  signOut: (accepted?: string[]) => mockSignOut(accepted),
}));

let mockBackup = { lastAt: null as number | null, cups: 0, photos: 0 };
const mockSync = jest.fn(async () => 'ok');
let mockOnly: string[] = [];
const mockShare = jest.fn(async (_p: string[]) => {});
jest.mock('../lib/share', () => ({ ...(jest.requireActual('../lib/share') as object), sharePhotosToKeep: (p: string[]) => mockShare(p) }));
jest.mock('../lib/sync', () => ({
  ...(jest.requireActual('../lib/sync') as object),
  backupStatus: async () => mockBackup,
  syncFresh: () => mockSync(),
  phoneOnlyPhotos: async () => mockOnly,
}));

const Settings = require('../app/settings').default as () => React.JSX.Element;

describe('Ayarlar', () => {
  beforeEach(() => {
    mockPush.mockClear();
    jest.restoreAllMocks();
    mockSession.value = null;
  });

  it('yedekleme satırı bekleyeni söyler; dokununca yedekler, olmazsa haber verir', async () => {
    mockSession.value = { user: { id: 'u1', email: 'a@b.c', app_metadata: { provider: 'google' } } };
    mockBackup = { lastAt: null, cups: 2, photos: 1 };
    await render(<Settings />);
    const row = await screen.findByText(tr.account.backupWaiting(2, 1));
    mockBackup = { lastAt: new Date().setHours(0, 0), cups: 0, photos: 0 };
    await fireEvent.press(row);
    const done = await screen.findByText(tr.account.backupDone(tr.account.today('00:00')));
    mockSync.mockImplementation(async () => 'error');
    await fireEvent.press(done);
    expect(await screen.findByText(tr.account.backupFailed)).toBeTruthy();
  });

  it('çıkışta eşitlenemezse "yine de çık" onayı açılır ve çalışır (iç içe onay)', async () => {
    mockSession.value = { user: { id: 'u1', email: 'a@b.c', app_metadata: { provider: 'google' } } };
    mockSignOut.mockResolvedValue('syncFailed');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<Settings />);
    await fireEvent.press(screen.getByText(tr.account.signOut));
    const first = alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];
    await act(async () => {
      first.find((b) => b.text === tr.account.signOut)!.onPress!();
    });
    await waitFor(() => expect(alert.mock.calls.some((c) => c[1] === tr.account.signOutSyncFailed)).toBe(true));
    const second = alert.mock.calls.find((c) => c[1] === tr.account.signOutSyncFailed)![2] as { text: string; onPress?: () => void }[];
    await act(async () => {
      second.find((b) => b.text === tr.account.signOutAnyway)!.onPress!();
    });
    await waitFor(() => expect(mockForceSignOut).toHaveBeenCalled());
  });

  describe('çıkışta yalnız bu telefonda duran fotoğraf', () => {
    type B = { text: string; onPress?: () => void };
    const start = async (result: string, only: string[]) => {
      mockSession.value = { user: { id: 'u1', email: 'a@b.c', app_metadata: { provider: 'google' } } };
      mockSignOut.mockReset().mockResolvedValue(result);
      mockForceSignOut.mockClear();
      mockShare.mockReset().mockResolvedValue(undefined);
      mockOnly = only;
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      await render(<Settings />);
      await fireEvent.press(screen.getByText(tr.account.signOut));
      const last = () => alert.mock.calls.at(-1)!;
      const tap = (text: string) => act(async () => (last()[2] as B[]).find((b) => b.text === text)!.onPress!());
      await tap(tr.account.signOut);
      return { alert, last, tap };
    };

    it('sayıyı söyler; paylaşınca kendiliğinden çıkmaz, yeniden sorar; "yine de çık" bu fotoğraflarla çıkar', async () => {
      const { alert, last, tap } = await start('photosOnly', ['cups/a.jpg', 'cups/b.jpg']);
      expect(last()[1]).toBe(tr.account.signOutPhotos(2));
      expect((last()[2] as B[]).map((b) => b.text)).toEqual([tr.account.signOutSharePhotos, tr.account.signOutStay, tr.account.signOutAnyway]);
      await tap(tr.account.signOutSharePhotos);
      expect(mockShare).toHaveBeenCalledWith(['cups/a.jpg', 'cups/b.jpg']);
      expect(alert).toHaveBeenCalledTimes(3);
      expect(last()[1]).toContain(tr.account.signOutPhotosCheck);
      expect(mockSignOut).toHaveBeenCalledTimes(1);
      mockSignOut.mockResolvedValue('ok');
      await tap(tr.account.signOutAnyway);
      expect(mockSignOut).toHaveBeenLastCalledWith(['cups/a.jpg', 'cups/b.jpg']);
      expect(mockForceSignOut).not.toHaveBeenCalled();
      expect(alert).toHaveBeenCalledTimes(3);
    });

    it('paylaşım hata verirse söyler ve yeniden sorar', async () => {
      const { last, tap } = await start('photosOnly', ['cups/a.jpg']);
      mockShare.mockRejectedValue(new Error('x'));
      await tap(tr.account.signOutSharePhotos);
      expect(last()[1]).toBe(`${tr.account.signOutPhotosShareFailed}\n\n${tr.account.signOutPhotos(1)}`);
    });

    it('eşitlenemezse iç içe onay da fotoğraf sayısını söyler ve çıkışı kilitlemez', async () => {
      const { last, tap } = await start('syncFailed', ['cups/a.jpg']);
      expect(last()[1]).toBe(`${tr.account.signOutSyncFailed}\n\n${tr.account.signOutPhotos(1)}`);
      await tap(tr.account.signOutAnyway);
      expect(mockForceSignOut).toHaveBeenCalledTimes(1);
    });

    it('kaybolacak bir şey yoksa ikinci soru yok', async () => {
      const { alert } = await start('ok', []);
      expect(alert).toHaveBeenCalledTimes(1);
      expect(mockForceSignOut).not.toHaveBeenCalled();
    });
  });

  it('hesapsızken "giriş yap" satırı görünür ve hesap ekranını açar', async () => {
    await render(<Settings />);
    expect(await screen.findByText(tr.account.signInRow)).toBeTruthy();
    expect(screen.queryByText(tr.account.signOut)).toBeNull();
    await fireEvent.press(screen.getByText(tr.account.signInRow));
    expect(mockPush).toHaveBeenCalledWith('/account');
  });

  it('tema satırı seçenekleri açar ve seçilen tema satırda görünür', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<Settings />);
    expect(screen.getByText(tr.settings.themes.system)).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.settings.theme));
    expect(alert).toHaveBeenCalledTimes(1);
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    expect(buttons.map((b) => b.text)).toEqual(expect.arrayContaining([tr.settings.themes.light, tr.settings.themes.dark]));
    buttons.find((b) => b.text === tr.settings.themes.dark)!.onPress!();
    await waitFor(() => expect(screen.getByText(tr.settings.themes.dark)).toBeTruthy());
    expect(screen.getByText(tr.settings.appearanceFixed)).toBeTruthy();
  });

  it('bildirim izni telefon ayarlarından kapalıysa uyarı ve ayarlara gitme satırı görünür', async () => {
    mockBlocked.value = true;
    try {
      await render(<Settings />);
      expect(await screen.findByText(tr.settings.notifyBlockedButton)).toBeTruthy();
      expect(screen.getByText(tr.settings.notifyBlocked)).toBeTruthy();
    } finally {
      mockBlocked.value = false;
    }
  });

  it('hareketi azalt anahtarı değişir', async () => {
    await render(<Settings />);
    await screen.findByLabelText(tr.settings.reduceMotion, { exact: false });
    const sw = screen.getByLabelText(tr.settings.reduceMotion, { exact: false });
    expect(sw.props.value).toBe(false);
    await fireEvent(sw, 'valueChange', true);
    await waitFor(() => expect(screen.getByLabelText(tr.settings.reduceMotion, { exact: false }).props.value).toBe(true));
  });
});
