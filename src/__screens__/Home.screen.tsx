/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { tr } from '../i18n/tr';
import { EMPTY_METRICS, type Metrics } from '../lib/metrics';
import type { CupEntry } from '../lib/types';

// Ana sayfa: fincan listesi kancası sahte; yerel saklama (ayar/profil) gerçek kalır.
let mockEntries: CupEntry[] | null = [];
let mockMetrics: Metrics | null = null;
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { router: { push: (p: string) => mockPush(p) }, useScrollToTop: () => {}, useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/useMetrics', () => ({ useMetrics: () => [mockMetrics, () => {}] }));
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
    mockMetrics = null;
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

  it('her zamanki kahve yalnız başka soru kartı yokken sorulur', async () => {
    const daily = (from: number) => Array.from({ length: 14 }, (_, i) => ({ ...cup(`u${i}`, 0), createdAt: new Date(Date.now() - (i + from) * 86_400_000).toISOString() }));
    const quiet = { ...EMPTY_METRICS, reminderEnabled: false, backupNudgeAt: new Date().toISOString(), widgetPromoDone: true };
    const show = async (m: Metrics | null, list: CupEntry[]) => {
      mockMetrics = m;
      mockEntries = list;
      const v = await render(<Home />);
      await act(async () => void (await new Promise((r) => setTimeout(r, 50))));
      const shown = !!screen.queryByText(tr.usual.title);
      await v.unmount();
      return shown;
    };
    expect(await show(quiet, daily(1))).toBe(true);
    expect(await show(null, daily(1))).toBe(false); // ölçümler okunmadı: kart çıkacak mı bilinmiyor
    expect(await show({ ...quiet, reminderEnabled: null }, daily(1))).toBe(false); // hatırlatma sorusu
    expect(await show(quiet, daily(2))).toBe(false); // seri kurtarma
  });

  it('uygulama kapatılmadan ertesi gün açılınca yeni günü gösterir (React Compiler eski günü saklamaz)', async () => {
    const handlers: ((s: AppStateStatus) => void)[] = [];
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((type: string, h: (s: AppStateStatus) => void) => {
      if (type === 'change') handlers.push(h);
      return { remove() {} };
    }) as never);
    jest.useFakeTimers({ now: new Date(2026, 11, 21, 22, 0) });
    try {
      mockEntries = [21, 20].map((d) => ({ ...cup(`d${d}`, 0), createdAt: new Date(2026, 11, d, 12).toISOString() }));
      await render(<Home />);
      await act(async () => void jest.advanceTimersByTime(3000));
      expect(screen.getByText(tr.home.board.streakDone)).toBeTruthy();
      // İki gün sonra ön plana gelir: bugünün fincanı yok, seri kurtarma kartı çıkar
      jest.setSystemTime(new Date(2026, 11, 23, 9, 0));
      await act(async () => {
        handlers.slice().forEach((h) => h('active'));
        jest.advanceTimersByTime(50);
      });
      expect(screen.queryByText(tr.home.board.streakDone)).toBeNull();
      expect(screen.getByText(tr.streakRescue.title)).toBeTruthy();
    } finally {
      jest.useRealTimers();
      spy.mockRestore();
    }
  });
});
