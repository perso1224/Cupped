/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import type { CupEntry } from '../lib/types';

import { Alert } from 'react-native';

let mockParams: Record<string, string> = { id: 'd1' };
let mockEntry: CupEntry | null = null;
const mockPush = jest.fn();
const mockRate = jest.fn(async (_id: string, rating: number | null) => ({ ...mockEntry!, rating }));
const mockDelete = jest.fn(async (_id: string) => {});
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    router: { push: (p: unknown) => mockPush(p), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (cb: () => void) => useEffect(cb, [cb]),
  };
});
jest.mock('../lib/storage', () => ({
  ...jest.requireActual<object>('../lib/storage'),
  getEntry: async () => mockEntry,
  deleteEntry: (id: string) => mockDelete(id),
  rateEntry: (id: string, r: number | null) => mockRate(id, r),
}));
jest.mock('../lib/useEntries', () => ({ useEntries: () => [] }));
jest.mock('../lib/reminders', () => ({ refreshReminder: async () => {} }));

const Detail = require('../app/cup/[id]').default as () => React.JSX.Element;

const base = {
  id: 'd1', createdAt: new Date(2025, 2, 12, 12).toISOString(), photoUri: null, method: 'espresso',
  placeName: 'Kahve Durağı', venueKind: 'independent', notes: ['fruity'], origin: null, score: 77,
  note: 'Çok güzel bir fincan',
  parts: { base: 50, effort: 5, depth: 5, discovery: 5, selectivity: 5 }, palateTypeId: 'fruity',
} as CupEntry;

describe('Fincan detayı', () => {
  beforeEach(() => {
    mockParams = { id: 'd1' };
    mockEntry = base;
    mockPush.mockClear();
    mockDelete.mockClear();
    jest.restoreAllMocks();
  });

  it('skor, yöntem, mekan ve notu gösterir', async () => {
    await render(<Detail />);
    expect((await screen.findAllByText('77')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(tr.methods.espresso).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Kahve Durağı/).length).toBeGreaterThan(0);
    expect(screen.getByText('Çok güzel bir fincan')).toBeTruthy();
  });

  it('puan dökümü kayıtlı sayıları okur; tutmayan eski kayıtta fark ayrı satırdır', async () => {
    await render(<Detail />);
    const b = tr.result.breakdown;
    expect(
      await screen.findByLabelText(`${tr.result.total(77)}: ${b.base} 50, ${b.effort} +5, ${b.discovery} +5, ${b.depth} +5, ${b.selectivity} +5, ${tr.result.oldRow} +7`),
    ).toBeTruthy();
  });

  it('dökümü olmayan eski fincanda uydurma parça göstermez', async () => {
    mockEntry = { ...base, score: 72, parts: { base: 0, effort: 0, depth: 0, discovery: 0, selectivity: 0 } };
    await render(<Detail />);
    expect(await screen.findByLabelText(`${tr.result.total(72)}: ${tr.result.noParts}`)).toBeTruthy();
    expect(screen.queryByText(tr.result.breakdown.effort)).toBeNull();
  });

  it('silme onay ister, onaylanınca deleteEntry çağrılır', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<Detail />);
    await fireEvent.press(await screen.findByText(tr.result.delete));
    expect(alert).toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] as { style?: string; onPress?: () => void }[];
    await buttons.find((b) => b.style === 'destructive')!.onPress!();
    expect(mockDelete).toHaveBeenCalledWith('d1');
  });

  it('düzenle /new?edit=<id> açar', async () => {
    await render(<Detail />);
    await fireEvent.press((await screen.findAllByText(tr.result.edit))[0]);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/new', params: { edit: 'd1' } });
  });

  it('olmayan kimlikte çökmez', async () => {
    mockEntry = null;
    mockParams = { id: 'yok' };
    await render(<Detail />);
    expect(await screen.findByText(tr.result.notFound)).toBeTruthy();
  });

  it('yıldızsız fincan sayfasından yıldızlanır ve değiştirilebilir; kaydedilemezse geri döner', async () => {
    await render(<Detail />);
    expect(await screen.findByText(tr.rating.ask)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(tr.rating.label(4)));
    expect(mockRate).toHaveBeenLastCalledWith('d1', 4);
    expect(await screen.findByText(tr.rating.thanks)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(tr.rating.label(2)));
    expect(mockRate).toHaveBeenLastCalledWith('d1', 2);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockRate.mockRejectedValueOnce(new Error('disk'));
    await fireEvent.press(screen.getByLabelText(tr.rating.label(5)));
    expect(alert).toHaveBeenCalledWith(tr.capture.saveError);
    expect(screen.getByLabelText(tr.rating.label(2)).props.accessibilityState.selected).toBe(true);
  });

  it('yıldızlı fincanda yıldız seçici çıkmaz', async () => {
    mockEntry = { ...base, rating: 3 };
    await render(<Detail />);
    expect(await screen.findByLabelText(tr.rating.label(3))).toBeTruthy();
    expect(screen.queryByText(tr.rating.ask)).toBeNull();
  });

  it('yıldız başka yerde değişince satır da değişir', async () => {
    const v = await render(<Detail />);
    await fireEvent.press(await screen.findByLabelText(tr.rating.label(4)));
    mockEntry = { ...base, rating: 2, note: 'değişti' };
    mockParams = { id: 'd1', x: '1' };
    await v.unmount();
    await render(<Detail />);
    expect(await screen.findByLabelText(tr.rating.label(2))).toBeTruthy();
  });

  it('"Fincanı kapat" yalnız Türk kahvesinde çıkar (diğerleri telve bırakmaz)', async () => {
    const v = await render(<Detail />);
    await screen.findByText('Çok güzel bir fincan');
    expect(screen.queryByText(tr.cupTurn.entry)).toBeNull();
    await v.unmount();
    mockEntry = { ...base, method: 'turkish' };
    await render(<Detail />);
    expect(await screen.findByText(tr.cupTurn.entry)).toBeTruthy();
  });
});
