/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach, afterEach } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import type { CupEntry } from '../lib/types';

// Damak Özeti ekranı: fincanlarla ilk slayt çizilir, sonraki slayta geçilir; fincan yoksa boş durum.
let mockEntries: CupEntry[] | null = [];
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: () => mockBack(), replace: () => {}, canGoBack: () => true, push: () => {} },
  useLocalSearchParams: () => ({ period: 'month' }),
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/share', () => ({ shareViewSafely: async () => 'ok' }));

const Wrapped = require('../app/wrapped').default as () => React.JSX.Element;

// Bu ayın başında 4 fincan (dönem aralığı içinde kalır).
function cup(id: string, day: number, p: Partial<CupEntry> = {}): CupEntry {
  const d = new Date();
  d.setDate(1);
  d.setHours(9, 0, 0, 0);
  d.setDate(day);
  return {
    id,
    createdAt: d.toISOString(),
    photoUri: null,
    method: 'filter',
    placeName: 'Moda Kahve',
    venueKind: 'independent',
    notes: ['fruity'],
    origin: null,
    score: 60 + day,
    parts: { base: 40, effort: 20, depth: 0, discovery: 0, selectivity: 0 },
    palateTypeId: 'pourover_philosopher',
    ...p,
  } as CupEntry;
}

describe('Damak Özeti', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockBack.mockClear();
    mockEntries = [];
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('fincan yokken boş durum görünür ve kapatılabilir', async () => {
    await render(<Wrapped />);
    expect(screen.getByText(tr.wrapped.empty)).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.result.done));
    expect(mockBack).toHaveBeenCalled();
  });

  it('fincanlarla ilk slayt çizilir; ileri ve geri gidilebilir', async () => {
    mockEntries = [cup('a', 1), cup('b', 1), cup('c', 1, { method: 'espresso', venueKind: 'home', placeName: null }), cup('d', 1)];
    await render(<Wrapped />);
    expect(screen.getByLabelText(/^Slayt 1 \/ \d+$/)).toBeTruthy();
    const slide = () => screen.getByRole('adjustable');
    await fireEvent(slide(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(screen.getByLabelText(/^Slayt 2 \/ \d+$/)).toBeTruthy();
    await fireEvent(slide(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(screen.getByLabelText(/^Slayt 1 \/ \d+$/)).toBeTruthy();
  });
});
