/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { tr } from '../i18n/tr';
import type { CupEntry } from '../lib/types';

// Türk kahvesinin şekeri ve "geçen sefer" satırı: form ve fincan sayfası gerçek, depolama sahte.
let mockParams: Record<string, string> = {};
let mockList: CupEntry[] = [];
const mockBack = jest.fn();
const mockCreate = jest.fn<(f: unknown) => Promise<unknown>>();
const mockEdit = jest.fn<(o: unknown, f: unknown) => Promise<unknown>>();
jest.mock('../lib/reminders', () => ({ refreshReminder: () => {} }));
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    router: { replace: jest.fn(), back: () => mockBack(), push: jest.fn(), canGoBack: () => true },
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (cb: () => void) => useEffect(cb, [cb]),
  };
});
jest.mock('../lib/cupSave', () => ({
  ...jest.requireActual<object>('../lib/cupSave'),
  createCup: (f: unknown) => mockCreate(f),
  editCup: (o: unknown, f: unknown) => mockEdit(o, f),
}));
jest.mock('../lib/storage', () => ({
  ...jest.requireActual<object>('../lib/storage'),
  loadEntries: async () => mockList,
  getEntry: async (id: string) => mockList.find((e) => e.id === id) ?? null,
}));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockList }));
jest.mock('../lib/useAccess', () => ({ useAccess: () => null }));
jest.mock('../lib/coffeeCheckRunner', () => ({ coffeeCheckAvailable: async () => false, checkCoffeePhoto: async () => null }));
jest.mock('../components/CameraStep', () => {
  const { Pressable, Text } = require('react-native');
  return { CameraStep: ({ onSkip }: { onSkip: () => void }) => <Pressable onPress={onSkip}><Text>SKIP</Text></Pressable> };
});

const NewCup = require('../app/new').default as () => React.JSX.Element;
const Detail = require('../app/cup/[id]').default as () => React.JSX.Element;
const t = tr.turkish;
const cup = (id: string, o: Partial<CupEntry> = {}) =>
  ({
    id, createdAt: new Date(2026, 10, 12, 12).toISOString(), photoUri: null, method: 'turkish', placeName: null, venueKind: 'home', notes: [], origin: null, brew: null, note: null, rating: null,
    score: 60, parts: { base: 40, effort: 20, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'classic_master', ...o,
  }) as CupEntry;

async function form() {
  await render(<NewCup />);
  await fireEvent.press(await screen.findByText('SKIP'));
  await screen.findByText(tr.capture.how);
}
const chosen = (label: string) => screen.getByRole('radio', { name: label }).props.accessibilityState?.selected;

describe('Türk kahvesi formu', () => {
  beforeEach(() => {
    mockParams = {};
    mockList = [];
    mockBack.mockClear();
    mockCreate.mockReset();
    mockEdit.mockReset();
    mockCreate.mockResolvedValue({ ok: true, id: 'x', badges: '' });
    mockEdit.mockResolvedValue('ok');
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  it('yalnız Türk kahvesinde görünür; hiç dokunmadan kaydedilir', async () => {
    await form();
    await fireEvent.press(screen.getByText(tr.methods.espresso));
    expect(screen.queryByText(t.sugarLabel)).toBeNull();
    await fireEvent.press(screen.getByText(tr.methods.turkish));
    expect(screen.getByText(t.sugarLabel)).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.capture.home));
    await fireEvent.press(screen.getByText(tr.capture.save));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ method: 'turkish', sugar: null })));
  });

  it('şeker seçilir; yeniden dokununca kalkar', async () => {
    await form();
    await fireEvent.press(screen.getByText(tr.methods.turkish));
    await fireEvent.press(screen.getByText(tr.capture.home));
    await fireEvent.press(screen.getByText(t.sugar.none));
    await fireEvent.press(screen.getByText(tr.capture.save));
    await waitFor(() => expect(mockCreate).toHaveBeenLastCalledWith(expect.objectContaining({ sugar: 'none' })));
    await fireEvent.press(screen.getByText(t.sugar.none));
    await fireEvent.press(screen.getByText(tr.capture.save));
    await waitFor(() => expect(mockCreate).toHaveBeenLastCalledWith(expect.objectContaining({ sugar: null })));
  });

  it('önceki seçim hazır gelir, kapatırken "vazgeç?" sormaz', async () => {
    mockList = [cup('a', { sugar: 'medium' })];
    await form();
    await waitFor(() => expect(chosen(t.sugar.medium)).toBe(true));
    await fireEvent.press(screen.getByLabelText(tr.a11y.close));
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalled();
  });

  it('düzenleme kendi seçimini gösterir ve değiştirir', async () => {
    mockList = [cup('b', { sugar: 'sweet' }), cup('a', { sugar: 'none', note: 'eski' })];
    mockParams = { edit: 'a' };
    await render(<NewCup />);
    await waitFor(() => expect(chosen(t.sugar.none)).toBe(true));
    await fireEvent.press(screen.getByText(t.sugar.little));
    await fireEvent.press(screen.getByText(tr.capture.saveChanges));
    await waitFor(() => expect(mockEdit).toHaveBeenCalledWith(mockList[1], expect.objectContaining({ sugar: 'little' })));
  });

  it('"aynısından" o fincanın şekerini alır', async () => {
    mockList = [cup('b', { sugar: 'sweet' }), cup('a', { sugar: 'none' })];
    mockParams = { again: 'a' };
    await form();
    await waitFor(() => expect(chosen(t.sugar.none)).toBe(true));
    await fireEvent.press(screen.getByText(tr.capture.save));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ sugar: 'none' })));
  });

  it('geçen seferki not görünür ama not alanını doldurmaz; ofiste görünmez', async () => {
    mockList = [cup('a', { method: 'filter', rating: 3, note: 'daha ince öğüt', brew: { doseG: 18, waterMl: null, grind: null } })];
    await form();
    expect(await screen.findByText(t.lastTime('18 g, ★3, daha ince öğüt'))).toBeTruthy();
    expect(screen.getByLabelText(t.lastTime(`18 g, ${t.stars(3)}, daha ince öğüt`))).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.capture.save));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ note: '', sugar: null })));
    await fireEvent.press(screen.getByText(tr.capture.office));
    expect(screen.queryByText(t.lastTime('18 g, ★3, daha ince öğüt'))).toBeNull();
  });
});

describe('Türk kahvesi fincan sayfası', () => {
  it('ayrıntıyı ve yeterli yıldız varsa ortalamayı söyler', async () => {
    mockParams = { id: 'c0' };
    mockList = [5, 4, 4, 5, 4].map((rating, i) => cup(`c${i}`, { rating, sugar: 'none' }));
    const v = await render(<Detail />);
    expect(await screen.findByText(t.value('none'))).toBeTruthy();
    expect(screen.getByText(t.average({ sugar: 'none', cups: 5, avg: 4.4 }))).toBeTruthy();
    await v.unmount();
    mockList = mockList.slice(0, 4);
    await render(<Detail />);
    expect(await screen.findByText(t.value('none'))).toBeTruthy();
    expect(screen.queryByText(/yıldız verdiğin|cups you rated/)).toBeNull();
  });
});
