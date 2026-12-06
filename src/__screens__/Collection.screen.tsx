/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { tr, upper } from '../i18n/tr';
import type { CupEntry } from '../lib/types';

// Koleksiyon sayfaları: yöntemler, mekanlar, rozetler.
let mockEntries: CupEntry[] | null = [];
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (p: unknown) => mockPush(p), back: () => {} }, useScrollToTop: () => {} }));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));

const Methods = require('../app/collection/methods').default as () => React.JSX.Element;
const Places = require('../app/collection/places').default as () => React.JSX.Element;
const Badges = require('../app/collection/badges').default as () => React.JSX.Element;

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

describe('Koleksiyon', () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockEntries = [];
  });

  it('yöntemler: denenen ve denenmeyen ayrı listelenir', async () => {
    mockEntries = [cup('a'), cup('b', { createdAt: '2026-03-11T12:00:00.000Z' })];
    await render(<Methods />);
    expect(await screen.findByText(upper(tr.collection.tried))).toBeTruthy();
    expect(screen.getByText(upper(tr.collection.untried))).toBeTruthy();
    expect(screen.getByText(tr.collection.methodsSummary(1, 5))).toBeTruthy();
    expect(screen.getAllByText(tr.collection.untriedSub)).toHaveLength(4);
    await fireEvent.press(screen.getByText(tr.methods.espresso));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/history', params: { method: 'espresso' } });
  });

  it('yöntemler: fincan yokken denenen bölümü yok', async () => {
    await render(<Methods />);
    expect(await screen.findByText(upper(tr.collection.untried))).toBeTruthy();
    expect(screen.queryByText(upper(tr.collection.tried))).toBeNull();
  });

  it('mekanlar: ziyaret sayısına göre listelenir ve dokununca geçmişe gider', async () => {
    mockEntries = [
      cup('a', { placeName: 'Kafe Bir', venueKind: 'independent' }),
      cup('b', { placeName: 'Kafe Bir', venueKind: 'independent', createdAt: '2026-03-11T12:00:00.000Z' }),
      cup('c', { placeName: 'Kafe İki', venueKind: 'independent', createdAt: '2026-03-12T12:00:00.000Z' }),
    ];
    await render(<Places />);
    expect(await screen.findByText(tr.collection.placesSummary(2, 3))).toBeTruthy();
    expect(screen.getByText('Kafe Bir')).toBeTruthy();
    expect(screen.getByText(/^2 ziyaret/)).toBeTruthy();
    expect(screen.getByText(/^1 ziyaret/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Kafe İki'));
    expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/history' }));
  });

  it('mekanlar: mekan yokken boş durum', async () => {
    await render(<Places />);
    expect(await screen.findByText(tr.collection.noPlaces)).toBeTruthy();
  });

  it('rozetler: fincan yokken kazanılan yok mesajı', async () => {
    await render(<Badges />);
    expect(await screen.findByText(tr.collection.noBadges)).toBeTruthy();
  });
});
