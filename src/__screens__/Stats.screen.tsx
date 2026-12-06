/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import { EMPTY_METRICS, type Metrics } from '../lib/metrics';
import type { CupEntry } from '../lib/types';

// Test istatistikleri: sayılar sahte metrik ve fincanlardan hesaplanır.
let mockEntries: CupEntry[] = [];
let mockMetrics: Metrics | null = null;
jest.mock('expo-router', () => ({ router: { push: () => {}, back: () => {} }, Redirect: () => null, useScrollToTop: () => {} }));
jest.mock('../lib/build', () => ({ IS_STORE_BUILD: false }));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/useMetrics', () => ({ useMetrics: () => [mockMetrics, () => {}] }));

const Stats = require('../app/stats').default as () => React.JSX.Element;

function cup(id: string, over: Partial<CupEntry> = {}): CupEntry {
  return {
    id,
    createdAt: '2026-03-10T12:00:00.000Z',
    photoUri: null,
    method: 'espresso',
    placeName: null,
    venueKind: 'home',
    notes: ['fruity'],
    origin: null,
    score: 70,
    parts: { base: 50, effort: 5, depth: 5, discovery: 5, selectivity: 5 },
    palateTypeId: 'fruity',
    ...over,
  } as CupEntry;
}

describe('Test istatistikleri', () => {
  it('metrik yüklenmemişken başlık çizilmez', async () => {
    mockMetrics = null;
    await render(<Stats />);
    expect(screen.queryByText(tr.stats.title)).toBeNull();
  });

  it('metrik ve fincanlardan hesaplanan sayıları gösterir', async () => {
    mockEntries = [cup('a'), cup('b'), cup('c'), cup('d')];
    mockMetrics = { ...EMPTY_METRICS, sharedCupIds: ['a'], shareTaps: { ...EMPTY_METRICS.shareTaps, result: 7 } as Metrics['shareTaps'], clubViews: 3 };
    await render(<Stats />);
    expect(await screen.findByText(tr.stats.title)).toBeTruthy();
    expect(screen.getByText(tr.stats.cupsShared(1, 4))).toBeTruthy();
    expect(screen.getByText('%25')).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
  });
});
