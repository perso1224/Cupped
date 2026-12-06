/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import type { CupEntry } from '../lib/types';

import { Alert } from 'react-native';

let mockParams: Record<string, string> = { id: 'd1' };
let mockEntry: CupEntry | null = null;
const mockPush = jest.fn();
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
});
