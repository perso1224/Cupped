/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { tr, upper } from '../i18n/tr';
import { placeKey } from '../lib/scoring';
import type { CupEntry } from '../lib/types';

let mockEntries: CupEntry[] | null = [];
let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (p: string) => mockPush(p), back: jest.fn(), canGoBack: () => true, replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => {},
}));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/reminders', () => ({ refreshReminder: async () => {} })); // yandaki fincan bölmesi (tablet) yükler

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
    mockParams = {};
  });

  it('mekan listesinin başında yıldızlar ve son not; yıldız yoksa hiçbir şey', async () => {
    mockParams = { place: placeKey({ placeName: 'Moc', venueKind: 'independent' })!, title: 'Moc' };
    const at = (id: string, method: CupEntry['method'], rating: number | null, note: string | null = null) => ({ ...cup(id, new Date(2025, 2, 12, 12, id.charCodeAt(0) % 60), method, 70), placeName: 'Moc', venueKind: 'independent' as const, rating, note });
    mockEntries = [at('a', 'filter', 5, 'şeftali'), at('b', 'filter', 4), at('c', 'milk', 2)];
    const v = await render(<History />);
    expect(await screen.findByText(tr.placeMemory.best(tr.methods.filter))).toBeTruthy();
    expect(screen.getByText(tr.placeMemory.stars(4.5, 2))).toBeTruthy();
    expect(screen.getByText(tr.placeMemory.stars(2, 1))).toBeTruthy();
    expect(screen.getByText(tr.placeMemory.note('şeftali'))).toBeTruthy();
    await v.unmount();
    mockEntries = [at('a', 'filter', null, 'şeftali')];
    await render(<History />);
    expect(screen.queryByText(tr.placeMemory.title)).toBeNull();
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

  it('takvim: tek fincanlı gün fincanı açar, çok fincanlı gün altta listelenir, ay değişir', async () => {
    mockEntries = [
      cup('m1', new Date(2025, 2, 12, 12), 'espresso', 71),
      cup('m2', new Date(2025, 2, 12, 9), 'filter', 66),
      cup('m3', new Date(2025, 2, 10, 12), 'turkish', 80),
      cup('f1', new Date(2025, 1, 5, 12), 'milk', 50),
    ];
    await render(<History />);
    await fireEvent.press(await screen.findByText(tr.history.calendarView));
    expect(await screen.findByText('Mart 2025')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^10 Mart Pazartesi/));
    expect(mockPush).toHaveBeenCalledWith('/cup/m3');
    expect(screen.queryByText(tr.methods.espresso)).toBeNull();
    await fireEvent.press(screen.getByLabelText(/^12 Mart Çarşamba, 2 fincan/));
    expect(await screen.findByText(tr.methods.espresso)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(tr.history.prevMonth));
    expect(await screen.findByText('Şubat 2025')).toBeTruthy();
    expect(screen.queryByText(tr.methods.espresso)).toBeNull();
  });

  it('ararken fincan sayısı eşiğin altına inse de arama kutusu kaybolmaz', async () => {
    const all = Array.from({ length: 8 }, (_, i) => cup(`h${i}`, new Date(2025, 2, 1 + i, 12), 'espresso', 60));
    mockEntries = all;
    const v = await render(<History />);
    await fireEvent.changeText(await screen.findByLabelText(tr.history.search), 'zzz');
    mockEntries = all.slice(1);
    await v.rerender(<History />);
    expect(screen.getByLabelText(tr.history.search)).toBeTruthy();
  });
});
