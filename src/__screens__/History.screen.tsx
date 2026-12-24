/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { tr, upper } from '../i18n/tr';
import type { CupEntry } from '../lib/types';

let mockEntries: CupEntry[] | null = [];
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (p: string) => mockPush(p), back: jest.fn(), canGoBack: () => true, replace: jest.fn() },
  useLocalSearchParams: () => ({}),
}));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));

const History = require('../app/history').default as () => React.JSX.Element;

function cup(id: string, at: Date, method: CupEntry['method'], score: number): CupEntry {
  return {
    id, createdAt: at.toISOString(), photoUri: null, method, placeName: null, venueKind: 'home',
    notes: ['fruity'], origin: null, score,
    parts: { base: 50, effort: 5, depth: 5, discovery: 5, selectivity: 5 }, palateTypeId: 'fruity',
  } as CupEntry;
}
const dayLabel = (d: Date) => upper(d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));

describe('Geçmiş ekranı', () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockEntries = [];
  });

  it('fincan yokken boş durum görünür', async () => {
    await render(<History />);
    expect(await screen.findByText(tr.history.empty)).toBeTruthy();
  });

  it('fincanları güne göre, yeniden eskiye gruplar', async () => {
    const d1 = new Date(2025, 2, 12, 12);
    const d2 = new Date(2025, 2, 10, 12);
    mockEntries = [
      cup('a', d1, 'espresso', 71),
      cup('b', new Date(2025, 2, 12, 9), 'filter', 66),
      cup('c', d2, 'turkish', 80),
    ];
    await render(<History />);
    const l1 = await screen.findByText(dayLabel(d1));
    const l2 = screen.getByText(dayLabel(d2));
    expect(l1).toBeTruthy();
    expect(screen.getAllByText(dayLabel(d1)).length).toBe(1);
    // Aynı gün tek başlık; sıra: yeni gün önce
    const order = screen.getAllByText(/2025/).map((n) => n.props.children as string);
    expect(order.indexOf(dayLabel(d1))).toBeLessThan(order.indexOf(dayLabel(d2)));
    expect(l2).toBeTruthy();
  });

  it('satıra dokununca fincan detayına gider', async () => {
    mockEntries = [cup('abc', new Date(2025, 2, 12, 12), 'espresso', 71)];
    await render(<History />);
    await fireEvent.press(await screen.findByText(tr.methods.espresso));
    expect(mockPush).toHaveBeenCalledWith('/cup/abc');
  });

  it('arama kutusu çok fincanda çıkar; mekana göre süzer, bulunamazsa söyler', async () => {
    mockEntries = Array.from({ length: 8 }, (_, i) => cup(`h${i}`, new Date(2025, 2, 1 + i, 12), 'espresso', 60));
    mockEntries[3] = { ...mockEntries[3], method: 'filter', venueKind: 'independent', placeName: 'Kadıköy Kahvecisi' };
    await render(<History />);
    const box = await screen.findByLabelText(tr.history.search);
    await fireEvent.changeText(box, 'kadikoy');
    expect(await screen.findByText(tr.history.filterSummary(1, 60))).toBeTruthy();
    expect(screen.queryByText(tr.methods.espresso)).toBeNull();
    await fireEvent.changeText(box, 'zzz');
    expect(await screen.findByText(tr.history.noMatch)).toBeTruthy();
  });
});
