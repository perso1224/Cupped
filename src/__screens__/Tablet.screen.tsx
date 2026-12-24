/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Dimensions, StyleSheet, type ViewStyle } from 'react-native';
import { tr } from '../i18n/tr';
import { fitsTwoColumns, listPaneWidth } from '../lib/contentWidth';
import type { CupEntry } from '../lib/types';

let mockEntries: CupEntry[] = [];
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockDelete = jest.fn(async (_id: string) => {});
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    router: { push: (p: unknown) => mockPush(p), back: () => mockBack(), canGoBack: () => true, replace: jest.fn() },
    useLocalSearchParams: () => ({}),
    useScrollToTop: () => {},
    useFocusEffect: (cb: () => void) => useEffect(cb, [cb]),
  };
});
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/reminders', () => ({ refreshReminder: async () => {} }));
jest.mock('../lib/storage', () => ({
  ...jest.requireActual<object>('../lib/storage'),
  getEntry: async (id: string) => mockEntries.find((e) => e.id === id) ?? null,
  deleteEntry: (id: string) => mockDelete(id),
}));

const History = require('../app/history').default as () => React.JSX.Element;
const Progress = require('../app/(tabs)/progress').default as () => React.JSX.Element;

const cup = (id: string, day: number, note: string) =>
  ({
    id, createdAt: new Date(2025, 2, day, 12).toISOString(), photoUri: null, method: 'espresso', placeName: `Mekan ${id}`, venueKind: 'independent',
    notes: ['fruity'], origin: null, score: 60 + day, note, rating: 4,
    parts: { base: 50, effort: 5, depth: 5, discovery: 5, selectivity: 5 }, palateTypeId: 'fruity',
  }) as CupEntry;

/** Pencereyi (döndürme, bölünmüş ekran) değiştirir. */
const resize = (width: number, fontScale = 1) =>
  act(async () => {
    const size = { width, height: 1000, scale: 2, fontScale };
    Dimensions.set({ window: size, screen: size });
  });
const row = (id: string) => screen.getAllByRole('button').find((n) => n.props.accessibilityState?.selected !== undefined && JSON.stringify(n).includes(`Mekan ${id}`))!;

describe('Tablet: iki sütun', () => {
  beforeEach(async () => {
    mockEntries = [cup('a', 12, 'not A'), cup('b', 11, 'not B'), cup('c', 10, 'not C')];
    mockPush.mockClear();
    mockBack.mockClear();
    mockDelete.mockClear();
    jest.restoreAllMocks();
    await resize(1180);
  });

  it('eşik sayfanın kendi genişliğine ve yazı boyuna bakar', () => {
    expect(fitsTwoColumns(699, 1)).toBe(false);
    expect(fitsTwoColumns(700, 1)).toBe(true);
    expect(fitsTwoColumns(700, 0.85)).toBe(true);
    expect(fitsTwoColumns(820, 1.3)).toBe(false);
    expect(fitsTwoColumns(1180, 1.3)).toBe(true);
    expect([700, 1024, 1366].map(listPaneWidth)).toEqual([320, 410, 440]);
  });

  it('Geçmiş: ilk fincan yanda açık gelir, satıra dokununca sayfa açılmadan değişir', async () => {
    await render(<History />);
    expect(await screen.findByText('not A')).toBeTruthy();
    expect(row('a').props.accessibilityState.selected).toBe(true);
    await fireEvent.press(row('b'));
    expect(await screen.findByText('not B')).toBeTruthy();
    expect(screen.queryByText('not A')).toBeNull();
    expect(row('b').props.accessibilityState.selected).toBe(true);
    expect(row('a').props.accessibilityState.selected).toBe(false);
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getAllByLabelText(new RegExp(`^(${tr.settings.back}|${tr.a11y.back(tr.settings.back)})$`))).toHaveLength(1); // yandaki fincanda ikinci bir Geri yok
  });

  it('Geçmiş: daralınca tek sütun, genişleyince seçilen fincan ve takvim yerinde', async () => {
    await render(<History />);
    await fireEvent.press(await screen.findByText(tr.history.calendarView));
    await fireEvent.press(screen.getByLabelText(/^10 Mart Pazartesi/));
    expect(await screen.findByText('not C')).toBeTruthy();
    expect(screen.getByLabelText(/^10 Mart Pazartesi/).props.accessibilityState.selected).toBe(true);
    await resize(500);
    expect(screen.queryByText('not C')).toBeNull();
    expect(screen.getByText('Mart 2025')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^12 Mart/));
    expect(mockPush).toHaveBeenCalledWith('/cup/a');
    await resize(820);
    expect(await screen.findByText('not C')).toBeTruthy();
    expect(screen.getByText('Mart 2025')).toBeTruthy();
  });

  it('Geçmiş: geniş pencerede dar kutu (yan ekran) tek sütun kalır', async () => {
    const v = await render(<History />);
    await fireEvent(v.root!, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 800 } } });
    expect(screen.queryByText('not A')).toBeNull();
  });

  it('Geçmiş: yandaki fincan silinince sıradaki açılır, sayfadan çıkılmaz', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<History />);
    await fireEvent.press(row('b'));
    await screen.findByText('not B');
    await fireEvent.press(screen.getByText(tr.result.delete));
    await act(async () => alert.mock.calls[0][2]!.find((b) => b.style === 'destructive')!.onPress!());
    expect(mockDelete).toHaveBeenCalledWith('b');
    expect(await screen.findByText('not C')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('İlerleme: genişken yan yana, büyük yazıda ve dar ekranda alt alta; seçilen dönem korunur', async () => {
    await render(<Progress />);
    const rows = () => JSON.stringify(screen.toJSON(), (k, v) => (k === 'style' ? StyleSheet.flatten(v as ViewStyle) : v)).includes('"gap":24');
    expect(rows()).toBe(true);
    await fireEvent.press(screen.getByText(tr.progress.month));
    expect(screen.getByText(tr.progress.monthAvg)).toBeTruthy();
    await resize(390);
    expect(rows()).toBe(false);
    expect(screen.getByText(tr.progress.monthAvg)).toBeTruthy();
    await resize(820, 1.5);
    expect(rows()).toBe(false);
  });
});
