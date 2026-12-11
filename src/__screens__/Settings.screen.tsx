/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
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
  notificationsBlocked: async () => mockBlocked.value,
  refreshReminder: async () => {},
  setReminderEnabled: async () => true,
}));
jest.mock('../lib/auth', () => ({
  useSession: () => null,
  currentSession: () => null,
  deleteAccount: async () => {},
  deleteAllDataEverywhere: async () => {},
  forceSignOut: async () => {},
  signOut: async () => {},
}));

const Settings = require('../app/settings').default as () => React.JSX.Element;

describe('Ayarlar', () => {
  beforeEach(() => {
    mockPush.mockClear();
    jest.restoreAllMocks();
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
