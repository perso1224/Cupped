/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import type { CupEntry } from '../lib/types';

// Ana sayfa: fincan listesi kancası sahte; yerel saklama (ayar/profil) gerçek kalır.
let mockEntries: CupEntry[] | null = [];
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { router: { push: (p: string) => mockPush(p) }, useScrollToTop: () => {}, useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/useMetrics', () => ({ useMetrics: () => [null, () => {}] }));
jest.mock('../lib/useAccess', () => ({ useAccess: () => null }));
jest.mock('../lib/auth', () => ({ useSession: () => null, currentSession: () => null }));
jest.mock('../lib/reminders', () => ({ setReminderEnabled: async () => true, notificationPermission: async () => 'ok' }));
jest.mock('../lib/survey', () => ({ isTourPending: async () => false, setTourPending: async () => {} }));
jest.mock('../../modules/cupped-widget', () => ({ CuppedWidget: null }));

const Home = require('../app/(tabs)/index').default as () => React.JSX.Element;

function cup(id: string, daysAgo: number): CupEntry {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(12, 0, 0, 0);
  return {
    id,
    createdAt: d.toISOString(),
    photoUri: null,
    method: 'espresso',
    placeName: null,
    venueKind: 'home',
    notes: ['fruity'],
    origin: null,
    score: 70,
    parts: { base: 50, effort: 5, depth: 5, discovery: 5, selectivity: 5 },
    palateTypeId: 'fruity',
  } as CupEntry;
}

describe('Ana sayfa', () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockEntries = [];
  });

  it('fincan yokken ilk fincan çağrısı görünür ve /new açar', async () => {
    await render(<Home />);
    expect(await screen.findByText(tr.home.ctaTitle)).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.home.ctaButton));
    expect(mockPush).toHaveBeenCalledWith('/new');
    expect(screen.queryByText(tr.streakRescue.title)).toBeNull();
  });

  it('fincanlar varken çağrı kartı yok', async () => {
    mockEntries = [cup('a', 0), cup('b', 3)];
    await render(<Home />);
    expect(await screen.findByText(tr.home.thisWeek)).toBeTruthy();
    expect(screen.queryByText(tr.home.ctaTitle)).toBeNull();
  });

  it('dün boş, önceki gün fincan varsa seri kurtarma kartı çıkar', async () => {
    mockEntries = [cup('a', 2), cup('b', 3)];
    await render(<Home />);
    expect(await screen.findByText(tr.streakRescue.title)).toBeTruthy();
    expect(screen.getByText(tr.streakRescue.body(2))).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.streakRescue.button));
    expect(mockPush).toHaveBeenCalledWith('/new?when=yesterday');
  });

  it('dün fincan varsa seri kurtarma kartı çıkmaz', async () => {
    mockEntries = [cup('a', 1), cup('b', 2)];
    await render(<Home />);
    expect(await screen.findByText(tr.home.thisWeek)).toBeTruthy();
    expect(screen.queryByText(tr.streakRescue.title)).toBeNull();
  });
});
