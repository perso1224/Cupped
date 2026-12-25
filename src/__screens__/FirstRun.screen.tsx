/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import { EMPTY_METRICS } from '../lib/metrics';

// "Önce ilk fincan" sırası (config/firstRun): anketten doğrudan ana sayfaya, giriş önerisi ilk fincandan sonra.
let mockOn = true;
let mockSession: object | null = null;
let mockEntries: object[] = [];
const mockPush = jest.fn();
const mockSetSurvey = jest.fn(async (_: unknown) => {});
const mockSaveProfile = jest.fn(async (_: unknown) => {});
jest.mock('../config/firstRun', () => ({
  get FIRST_CUP_FIRST() {
    return mockOn;
  },
}));
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { router: { push: (p: string) => mockPush(p) }, useScrollToTop: () => {}, useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});
jest.mock('../lib/auth', () => ({ useSession: () => mockSession, currentSession: () => mockSession }));
jest.mock('../lib/survey', () => ({ setSurvey: (v: unknown) => mockSetSurvey(v), setTourPending: async () => {}, isTourPending: async () => false }));
jest.mock('../lib/storage', () => ({ ...jest.requireActual<object>('../lib/storage'), saveProfile: (p: unknown) => mockSaveProfile(p), updateMetrics: async () => {} }));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
const mockMetrics = EMPTY_METRICS;
jest.mock('../lib/useMetrics', () => ({ useMetrics: () => [mockMetrics, () => {}] }));
jest.mock('../lib/useAccess', () => ({ useAccess: () => null }));
jest.mock('../lib/reminders', () => ({ setReminderEnabled: async () => true, notificationPermission: async () => 'ok' }));
jest.mock('../../modules/cupped-widget', () => ({ CuppedWidget: null }));

const Onboarding = require('../app/onboarding').default as () => React.JSX.Element;
const Home = require('../app/(tabs)/index').default as () => React.JSX.Element;

async function toReveal() {
  await render(<Onboarding />);
  await fireEvent.press(screen.getByText(tr.onboarding.start));
  await fireEvent.press(screen.getByText(tr.onboarding.place.cafe));
  await waitFor(() => screen.getByText(tr.methods.espresso));
  await fireEvent.press(screen.getByText(tr.methods.espresso));
  await waitFor(() => screen.getByText(tr.onboarding.skip));
  await fireEvent.press(screen.getByText(tr.onboarding.skip));
}

const cup = {
  id: 'a', createdAt: new Date().toISOString(), photoUri: null, method: 'espresso', placeName: null, venueKind: 'home', notes: [], origin: null,
  score: 70, parts: { base: 50, effort: 5, depth: 5, discovery: 5, selectivity: 5 }, palateTypeId: 'fruity',
};

describe('İlk açılış sırası', () => {
  beforeEach(() => {
    mockOn = true;
    mockSession = null;
    mockEntries = [cup];
    jest.clearAllMocks();
  });

  it('açıkken anket biter bitmez profil kaydedilir, giriş ekranı araya girmez', async () => {
    await toReveal();
    await fireEvent.press(screen.getByText(tr.onboarding.finish));
    await waitFor(() => expect(mockSetSurvey).toHaveBeenCalledWith(null));
    expect(mockSaveProfile).toHaveBeenCalledWith(expect.objectContaining({ usualPlace: 'cafe' }));
  });

  it('açıkken son sayfadaki "zaten hesabım var" cevapları saklayıp girişe götürür', async () => {
    await toReveal();
    await fireEvent.press(screen.getByText(tr.onboarding.haveAccount));
    await waitFor(() => expect(mockSetSurvey).toHaveBeenCalledWith({ profile: expect.objectContaining({ usualPlace: 'cafe' }) }));
    expect(mockSaveProfile).not.toHaveBeenCalled();
  });

  it('kapalıyken bugünkü sıra: cevaplar girişi bekler, son sayfada giriş bağlantısı yok', async () => {
    mockOn = false;
    await toReveal();
    expect(screen.queryByText(tr.onboarding.haveAccount)).toBeNull();
    await fireEvent.press(screen.getByText(tr.onboarding.finish));
    await waitFor(() => expect(mockSetSurvey).toHaveBeenCalledWith({ profile: expect.anything() }));
    expect(mockSaveProfile).not.toHaveBeenCalled();
  });

  it('ilk fincandan sonra ana sayfada giriş önerilir, hatırlatma sorusu bekler', async () => {
    await render(<Home />);
    expect(await screen.findByText(tr.homePrompt.firstCupTitle)).toBeTruthy();
    expect(screen.queryByText(tr.homePrompt.reminderTitle)).toBeNull();
    await fireEvent.press(screen.getByText(tr.homePrompt.backupYes));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/account'));
  });

  it('girişliyken ya da kapalıyken önerilmez', async () => {
    mockSession = {};
    const v = await render(<Home />);
    expect(await screen.findByText(tr.homePrompt.reminderTitle)).toBeTruthy();
    expect(screen.queryByText(tr.homePrompt.firstCupTitle)).toBeNull();
    await v.unmount();
    mockSession = null;
    mockOn = false;
    await render(<Home />);
    expect(await screen.findByText(tr.homePrompt.reminderTitle)).toBeTruthy();
    expect(screen.queryByText(tr.homePrompt.firstCupTitle)).toBeNull();
  });
});
