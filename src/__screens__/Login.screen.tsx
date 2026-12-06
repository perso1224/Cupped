/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { tr } from '../i18n/tr';

// Giriş ekranı: anket sonrası "hesapsız devam" ve Google/Apple sonuçları.
const mockSignInWithGoogle = jest.fn(async (): Promise<string> => 'ok');
const mockSignInWithApple = jest.fn(async (): Promise<string> => 'ok');
const mockAppleAvailable = jest.fn(async () => false);
const mockSetSurvey = jest.fn(async (_: unknown) => {});
const mockSetTourPending = jest.fn(async (_: unknown) => {});
const mockSaveProfile = jest.fn(async (_: unknown) => {});
const mockProfile = { name: 'Test' };

jest.mock('../lib/auth', () => ({
  signInWithApple: () => mockSignInWithApple(),
  signInWithGoogle: () => mockSignInWithGoogle(),
  appleAvailable: () => mockAppleAvailable(),
  useSession: () => null,
  currentSession: () => null,
}));
jest.mock('../lib/survey', () => ({
  useSurvey: () => ({ profile: mockProfile }),
  setSurvey: (v: unknown) => mockSetSurvey(v),
  setTourPending: (v: unknown) => mockSetTourPending(v),
}));
jest.mock('../lib/storage', () => ({ ...jest.requireActual<object>('../lib/storage'), saveProfile: (p: unknown) => mockSaveProfile(p) }));
jest.mock('expo-apple-authentication', () => {
  const { Pressable, Text } = require('react-native');
  return {
    AppleAuthenticationButton: ({ onPress }: { onPress: () => void }) => (
      <Pressable testID="apple-button" onPress={onPress}><Text>apple-btn</Text></Pressable>
    ),
    AppleAuthenticationButtonType: { CONTINUE: 0 },
    AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 1 },
  };
});

const Login = require('../app/login').default as () => React.JSX.Element;

describe('Giriş', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    mockSignInWithGoogle.mockReset().mockResolvedValue('ok');
    mockSignInWithApple.mockReset().mockResolvedValue('ok');
    mockAppleAvailable.mockReset().mockResolvedValue(false);
    mockSetSurvey.mockClear();
    mockSetTourPending.mockClear();
    mockSaveProfile.mockClear();
  });

  it('"hesapsız devam" profili kaydedip anketi kapatır', async () => {
    await render(<Login />);
    await fireEvent.press(screen.getByText(tr.account.skip));
    await waitFor(() => expect(mockSetSurvey).toHaveBeenCalledWith(null));
    expect(mockSetTourPending).toHaveBeenCalledWith(true);
    expect(mockSaveProfile).toHaveBeenCalledWith(mockProfile);
  });

  it('Google girişi başarılıysa uyarı çıkmaz', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<Login />);
    await fireEvent.press(screen.getByText(tr.account.google));
    await waitFor(() => expect(mockSignInWithGoogle).toHaveBeenCalledTimes(1));
    expect(alert).not.toHaveBeenCalled();
  });

  it('Google girişi iptal edilirse hiçbir şey göstermez', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockSignInWithGoogle.mockResolvedValue('cancelled');
    await render(<Login />);
    await fireEvent.press(screen.getByText(tr.account.google));
    await waitFor(() => expect(mockSignInWithGoogle).toHaveBeenCalledTimes(1));
    expect(alert).not.toHaveBeenCalled();
  });

  it('Google girişi hata verirse uyarı çıkar', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockSignInWithGoogle.mockResolvedValue('error');
    await render(<Login />);
    await fireEvent.press(screen.getByText(tr.account.google));
    await waitFor(() => expect(alert).toHaveBeenCalledWith(tr.account.signInFailed));
  });

  it('Apple düğmesi yalnız Apple kullanılabilirse görünür', async () => {
    await render(<Login />);
    await waitFor(() => expect(mockAppleAvailable).toHaveBeenCalled());
    expect(screen.queryByTestId('apple-button')).toBeNull();
  });

  it('Apple kullanılabilirse düğme görünür ve giriş çağrılır', async () => {
    mockAppleAvailable.mockResolvedValue(true);
    await render(<Login />);
    const btn = await screen.findByTestId('apple-button');
    await fireEvent.press(btn);
    await waitFor(() => expect(mockSignInWithApple).toHaveBeenCalledTimes(1));
  });
});
