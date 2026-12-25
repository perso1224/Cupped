/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { tr } from '../i18n/tr';
import type { CupEntry } from '../lib/types';

// Alışkanlıkla dolan form + Türk kahvesinin şekeri + "geçen sefer" satırı birlikte (tek tek testleri ayrı dosyalarda).
let mockParams: Record<string, string> = {};
let mockList: CupEntry[] = [];
const mockBack = jest.fn();
const mockCreate = jest.fn<(f: unknown) => Promise<unknown>>();
jest.mock('../lib/reminders', () => ({ refreshReminder: () => {} }));
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), back: () => mockBack(), push: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../lib/cupSave', () => ({ ...jest.requireActual<object>('../lib/cupSave'), createCup: (f: unknown) => mockCreate(f) }));
jest.mock('../lib/storage', () => ({
  ...jest.requireActual<object>('../lib/storage'),
  loadEntries: async () => mockList,
  getEntry: async (id: string) => mockList.find((e) => e.id === id) ?? null,
}));
jest.mock('../lib/useAccess', () => ({ useAccess: () => null }));
jest.mock('../lib/coffeeCheckRunner', () => ({ coffeeCheckAvailable: async () => false, checkCoffeePhoto: async () => null }));
jest.mock('../components/CameraStep', () => {
  const { Pressable, Text } = require('react-native');
  return {
    CameraStep: ({ onSkip, onPhoto }: { onSkip: () => void; onPhoto: (u: string, w: number, d: string | null) => void }) => (
      <>
        <Pressable onPress={onSkip}><Text>SKIP</Text></Pressable>
        <Pressable onPress={() => onPhoto('file:///x.jpg', 100, 'yesterday')}><Text>DUNKU</Text></Pressable>
      </>
    ),
  };
});

const NewCup = require('../app/new').default as () => React.JSX.Element;
const t = tr.turkish;
const past = (id: string, hours: number, o: Partial<CupEntry> = {}) =>
  ({
    id, createdAt: new Date(Date.now() - hours * 3_600_000).toISOString(), photoUri: null, method: 'filter', placeName: null, venueKind: 'home', notes: [], origin: null, brew: null, note: null, rating: null,
    score: 60, parts: { base: 60, effort: 0, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'classic_master', ...o,
  }) as CupEntry;
const habit = () => Array.from({ length: 21 }, (_, i) => past(`h${i}`, (i + 1) * 24, i ? {} : { note: 'ince öğüt' }));
const turk = (o: Partial<CupEntry> = {}) => past('t', 11, { method: 'turkish', sugar: 'medium', note: 'köpüğü az', ...o });

async function form(button = 'SKIP') {
  await render(<NewCup />);
  await fireEvent.press(await screen.findByText(button));
  await screen.findByText(tr.capture.how);
}
const chosen = (label: string) => screen.getByRole('radio', { name: label }).props.accessibilityState?.selected;
async function save() {
  await fireEvent.press(screen.getByText(tr.capture.save));
  await waitFor(() => expect(mockCreate).toHaveBeenCalled());
  return mockCreate.mock.calls.at(-1)![0];
}

describe('hazır form + şeker + geçen sefer', () => {
  beforeEach(() => {
    mockParams = {};
    mockList = [];
    mockBack.mockClear();
    mockCreate.mockReset();
    mockCreate.mockResolvedValue({ ok: true, id: 'x', badges: '' });
    jest.spyOn(Alert, 'alert').mockClear().mockImplementation(() => {});
  });

  it('satır seçili yönteme uyar; alışkanlık başka yöntemi seçse de şeker hatırlanır', async () => {
    mockList = [turk(), ...habit()];
    await form();
    await waitFor(() => expect(chosen(tr.methods.filter)).toBe(true));
    expect(screen.getByText(t.lastTime('ince öğüt'))).toBeTruthy();
    expect(screen.queryByText(t.sugarLabel)).toBeNull();
    await fireEvent.press(screen.getByText(tr.methods.turkish));
    expect(chosen(t.sugar.medium)).toBe(true);
    expect(screen.getByText(t.lastTime('köpüğü az'))).toBeTruthy();
    expect(screen.queryByText(t.lastTime('ince öğüt'))).toBeNull();
    expect(await save()).toMatchObject({ method: 'turkish', sugar: 'medium', note: '', where: { kind: 'home' } });
  });

  it('dokunulan şeker yöntem değişince kaydedilmez, kapatırken sormaz', async () => {
    mockList = [turk(), ...habit()];
    await form();
    await waitFor(() => expect(chosen(tr.methods.filter)).toBe(true));
    await fireEvent.press(screen.getByText(tr.methods.turkish));
    await fireEvent.press(screen.getByText(t.sugar.sweet));
    await fireEvent.press(screen.getByText(tr.methods.filter));
    expect(await save()).toMatchObject({ method: 'filter', sugar: null });
    await fireEvent.press(screen.getByLabelText(tr.a11y.close));
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('alışkanlık mekandaysa evdeki not görünmez', async () => {
    mockList = [turk(), ...habit().map((e) => ({ ...e, venueKind: 'independent' as const, placeName: 'Moc' }))];
    await form();
    await waitFor(() => expect(chosen('Moc')).toBe(true));
    expect(screen.queryByText(/^(Geçen sefer|Last time)/)).toBeNull();
    expect(await save()).toMatchObject({ method: 'filter', where: { kind: 'place', name: 'Moc' }, sugar: null });
  });

  it('"aynısından" alışkanlığı ve son şekeri ezer', async () => {
    mockList = [turk(), ...habit(), past('old', 900, { method: 'turkish', sugar: 'none' })];
    mockParams = { again: 'old' };
    await form();
    await waitFor(() => expect(chosen(t.sugar.none)).toBe(true));
    expect(await save()).toMatchObject({ method: 'turkish', sugar: 'none', when: 'now' });
  });

  it('dün: son fincan şekeriyle gelir', async () => {
    mockList = [turk(), ...habit()];
    mockParams = { when: 'yesterday' };
    await form();
    await waitFor(() => expect(chosen(t.sugar.medium)).toBe(true));
    expect(await save()).toMatchObject({ method: 'turkish', sugar: 'medium', when: 'yesterday' });
  });

  it('dünkü fotoğraf günü değiştirir, form tutarlı kalır', async () => {
    mockList = [turk(), ...habit()];
    await form('DUNKU');
    await waitFor(() => expect(chosen(tr.methods.filter)).toBe(true));
    expect(await save()).toMatchObject({ method: 'filter', sugar: null, when: 'yesterday' });
  });

  it.each([1, 3, 5])('%i fincanda son fincan ve şekeri', async (n) => {
    mockList = [turk(), ...habit().slice(0, n - 1)];
    await form();
    await waitFor(() => expect(chosen(t.sugar.medium)).toBe(true));
    expect(await save()).toMatchObject({ method: 'turkish', sugar: 'medium' });
  });
});
