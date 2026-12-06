/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import type { CupEntry } from '../lib/types';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useScrollToTop: () => {}, useFocusEffect: () => {} }));
let mockEntries: CupEntry[] | null = [];
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));

const Progress = require('../app/(tabs)/progress').default as () => React.JSX.Element;

function cup(id: string, daysAgo: number, score: number): CupEntry {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(12, 0, 0, 0);
  return {
    id, createdAt: d.toISOString(), photoUri: null, method: 'espresso', placeName: null, venueKind: 'home',
    notes: ['fruity'], origin: null, score,
    parts: { base: 50, effort: 5, depth: 5, discovery: 5, selectivity: 5 }, palateTypeId: 'fruity',
  } as CupEntry;
}

describe('İlerleme ekranı', () => {
  beforeEach(() => { mockEntries = []; });

  it('fincan yokken çökmeden çizilir', async () => {
    await render(<Progress />);
    expect(await screen.findByText(tr.progress.trendTitle)).toBeTruthy();
  });

  it('birkaç fincanla çizilir ve dönem raporu başlığı görünür', async () => {
    mockEntries = [cup('a', 0, 70), cup('b', 1, 75), cup('c', 2, 80), cup('d', 9, 60)];
    await render(<Progress />);
    expect(await screen.findByText(tr.progress.trendTitle)).toBeTruthy();
    expect(screen.getByText(tr.progress.periodReport)).toBeTruthy();
  });
});
