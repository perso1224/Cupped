/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import { getPalateType } from '../lib/palate';
import type { CupEntry } from '../lib/types';

// Sonuç ekranı: kayıt araması sahte; kart bileşenleri gerçek.
let mockParams: Record<string, string> = { id: 'r1' };
let mockAll: CupEntry[] = [];
let mockEntry: CupEntry | null = null;
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (cb: () => void) => useEffect(cb, [cb]),
    useNavigation: () => ({ addListener: () => () => {} }),
  };
});
jest.mock('../lib/storage', () => ({
  ...jest.requireActual<object>('../lib/storage'),
  getEntry: async () => mockEntry,
}));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockAll }));
jest.mock('../lib/reminders', () => ({ refreshReminder: async () => {} }));

const mockImpact = jest.fn(async () => {});
const mockNotify = jest.fn(async () => {});
jest.mock('expo-haptics', () => ({
  impactAsync: () => mockImpact(),
  notificationAsync: () => mockNotify(),
  selectionAsync: async () => {},
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));

const Result = require('../app/result/[id]').default as () => React.JSX.Element;

describe('Sonuç ekranı', () => {
  beforeEach(() => {
    mockParams = { id: 'r1' };
    mockEntry = null;
    mockAll = [];
  });

  it('kayıt için skor ve yöntemi gösterir', async () => {
    mockEntry = {
      id: 'r1',
      createdAt: new Date().toISOString(),
      photoUri: null,
      method: 'espresso',
      placeName: null,
      venueKind: 'home',
      notes: ['fruity'],
      origin: null,
      score: 73,
      parts: { base: 50, effort: 5, depth: 5, discovery: 5, selectivity: 5 },
      palateTypeId: 'fruity',
    } as CupEntry;
    await render(<Result />);
    expect((await screen.findAllByText('73')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(tr.methods.espresso).length).toBeGreaterThan(0);
    expect(screen.getByText(tr.result.done)).toBeTruthy();
  });

  it('olmayan kimlikte çökmez, bulunamadı gösterir', async () => {
    mockParams = { id: 'yok' };
    await render(<Result />);
    expect(await screen.findByText(tr.result.notFound)).toBeTruthy();
  });

  it('5. fincanda damak tipi kutlanır; 4. ve 6. fincanda ya da sonradan açınca çıkmaz', async () => {
    const c = (i: number) => ({ id: `r${i}`, createdAt: new Date(2026, 10, i, 9).toISOString(), photoUri: null, method: 'espresso', placeName: null, venueKind: 'home', notes: [], origin: null, score: 60, parts: { base: 40, effort: 20, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'classic_master' }) as unknown as CupEntry;
    mockEntry = c(1);
    for (const [n, fresh, shown] of [[5, '1', 1], [4, '1', 0], [6, '1', 0], [5, '', 0]] as const) {
      mockAll = Array.from({ length: n }, (_, i) => c(i + 1));
      mockParams = { id: 'r1', fresh };
      const v = await render(<Result />);
      await screen.findByText(tr.result.done);
      expect(screen.queryAllByText(tr.result.typeReady)).toHaveLength(shown);
      await v.unmount();
    }
  });

  it('geçmiş güne eklenen yeni fincanda kart bugünkü tipi gösterir, "ilk fincanın" denmez', async () => {
    const c = (i: number) => ({ id: `r${i}`, createdAt: new Date(2026, 10, i, 9).toISOString(), photoUri: null, method: 'espresso', placeName: null, venueKind: 'home', notes: [], origin: null, score: 60, parts: { base: 40, effort: 20, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'oat_milk_diplomat' }) as unknown as CupEntry;
    mockEntry = c(1); // en eski güne eklendi
    mockAll = [1, 2, 3, 4, 5].map(c);
    const old = getPalateType('oat_milk_diplomat').name;
    for (const [fresh, shown] of [['1', 0], ['', 1]] as const) {
      mockParams = { id: 'r1', fresh };
      const v = await render(<Result />);
      await screen.findByText(tr.result.done);
      expect(screen.queryAllByText(old)).toHaveLength(shown);
      expect(screen.queryAllByText(tr.cupStory({ kind: 'first' }))).toHaveLength(shown);
      await v.unmount();
    }
  });

  it('yeni fincanda dokunuş hareketi hemen bitirir, titreşim bir kez; düğme ilk andan çalışır', async () => {
    const c = { id: 'r1', createdAt: new Date().toISOString(), photoUri: null, method: 'filter', placeName: null, venueKind: 'home', notes: [], origin: null, score: 80, parts: { base: 40, effort: 40, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'classic_master' } as unknown as CupEntry;
    mockEntry = c;
    mockAll = [c, { ...c, id: 'r0' }];
    mockParams = { id: 'r1', fresh: '1' };
    mockImpact.mockClear();
    const v = await render(<Result />);
    const done = await screen.findByText(tr.result.done);
    expect(screen.getByLabelText(`${tr.methods.filter}, ${tr.passport.cups(2)}`)).toBeTruthy(); // damga: ikinci filtre
    expect(mockImpact).not.toHaveBeenCalled();
    const moving = screen.getByTestId('method-seal');
    const root = v.container.queryAll((n) => typeof n.props.onStartShouldSetResponderCapture === 'function')[0];
    let taken: unknown;
    await act(async () => {
      taken = root.props.onStartShouldSetResponderCapture();
      root.props.onStartShouldSetResponderCapture();
    });
    expect(taken).toBe(false); // dokunuş alttaki düğmeye geçer
    expect(mockImpact).toHaveBeenCalledTimes(1);
    // iPhone'da native animasyonun sürdüğü görünüm React'ten opaklık almaz: damga yeni görünümle gelmeli
    expect(screen.getByTestId('method-seal')).not.toBe(moving);
    expect(mockNotify).not.toHaveBeenCalled(); // başarı titreşimi yalnız kazanılan rozette
    await fireEvent.press(done);
    expect(jest.mocked(require('expo-router').router.back)).toHaveBeenCalledTimes(1);
  });
});
