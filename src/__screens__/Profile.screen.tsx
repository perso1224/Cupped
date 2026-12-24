/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import type { CupEntry } from '../lib/types';

// Profil: fincan ve metrik kancaları sahte; sayılar listeden hesaplanır.
let mockEntries: CupEntry[] | null = [];
const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { router: { push: (p: string) => mockPush(p) }, useScrollToTop: () => {}, useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});
const mockRate = jest.fn(async (id: string, rating: number | null) => {
  mockEntries = mockEntries!.map((e) => (e.id === id ? { ...e, rating } : e));
  return mockEntries.find((e) => e.id === id)!;
});
jest.mock('../lib/storage', () => ({ ...jest.requireActual<object>('../lib/storage'), rateEntry: (id: string, r: number | null) => mockRate(id, r) }));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/useMetrics', () => ({ useMetrics: () => [null, () => {}] }));

const Profile = require('../app/(tabs)/profile').default as () => React.JSX.Element;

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

describe('Profil', () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockEntries = [];
  });

  it('fincan yokken boş koleksiyon sayılarıyla açılır', async () => {
    await render(<Profile />);
    expect(await screen.findByText(tr.profile.title)).toBeTruthy();
    expect(screen.getByText(tr.profile.noNick)).toBeTruthy();
    expect(screen.getByText('0/5')).toBeTruthy(); // yöntem sayısı
  });

  it('mekan ve yöntem sayıları veriyle eşleşir', async () => {
    mockEntries = [
      cup('a', { method: 'espresso', placeName: 'Kafe Bir', venueKind: 'independent' }),
      cup('b', { method: 'filter', placeName: 'Kafe Bir', venueKind: 'independent', createdAt: '2026-03-11T12:00:00.000Z' }),
      cup('c', { method: 'espresso', placeName: 'Kafe İki', venueKind: 'independent', createdAt: '2026-03-12T12:00:00.000Z' }),
    ];
    await render(<Profile />);
    expect(await screen.findByText('2/5')).toBeTruthy(); // 2 farklı yöntem
    // 2 farklı mekan (sayarak artan sayılar da bir an "2" gösterebilir: bitmesi beklenir)
    await waitFor(() => expect(screen.getAllByText('2')).toHaveLength(1));
  });

  it('satırlara dokununca ilgili sayfa açılır', async () => {
    await render(<Profile />);
    await fireEvent.press(await screen.findByText(tr.profile.placesPlural));
    expect(mockPush).toHaveBeenLastCalledWith('/collection/places');
    await fireEvent.press(screen.getByText(tr.profile.methodsPlural));
    expect(mockPush).toHaveBeenLastCalledWith('/collection/methods');
    await fireEvent.press(screen.getByText(tr.profile.badges));
    expect(mockPush).toHaveBeenLastCalledWith('/collection/badges');
    await fireEvent.press(screen.getByText(tr.profile.showCard));
    expect(mockPush).toHaveBeenLastCalledWith('/card');
  });

  it('tat kartı: yıldız azken kaç fincan kaldığını, yetince içilenle sevilenin farkını söyler', async () => {
    const day = (i: number) => new Date(Date.UTC(2026, 1, 1 + i)).toISOString();
    const list = [
      ...Array.from({ length: 9 }, (_, i) => cup(`m${i}`, { method: 'milk', rating: 2, createdAt: day(i) })),
      ...Array.from({ length: 6 }, (_, i) => cup(`f${i}`, { method: 'filter', rating: 5, createdAt: day(9 + i) })),
    ];
    mockEntries = list.slice(0, 3);
    const v = await render(<Profile />);
    expect(await screen.findByText(tr.taste.learning(2))).toBeTruthy();
    mockEntries = list;
    await v.rerender(<Profile />);
    expect(await screen.findByText(tr.taste.other(tr.methods.milk))).toBeTruthy();
    expect(screen.getByText(tr.methods.filter)).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.taste.help));
    expect(await screen.findByText(tr.taste.helpBody)).toBeTruthy();
  });

  it('tat kartından yıldız: fincan yerinde kalır, istenirse sıradakine geçilir', async () => {
    const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    mockEntries = [cup('yeni', { method: 'milk', createdAt: ago(2) }), cup('eski', { method: 'filter', createdAt: ago(30) })];
    const v = await render(<Profile />);
    await fireEvent.press(await screen.findByLabelText(tr.rating.label(4)));
    expect(mockRate).toHaveBeenCalledWith('yeni', 4);
    await v.rerender(<Profile />);
    expect(screen.getByLabelText(tr.rating.label(4)).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(await screen.findByText(tr.taste.nextCup));
    expect(screen.getByLabelText(tr.rating.label(4)).props.accessibilityState.selected).toBe(false);
    await fireEvent.press(screen.getByLabelText(tr.rating.label(2)));
    expect(mockRate).toHaveBeenLastCalledWith('eski', 2);
  });
});
