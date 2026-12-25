/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import { entryHash } from '../lib/syncMerge';
import type { CupEntry } from '../lib/types';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (p: unknown) => mockPush(p) } }));
const mockSave = jest.fn<(u: unknown, sugar?: unknown) => Promise<unknown>>();
const mockUndo = jest.fn<(s: unknown) => Promise<boolean>>();
jest.mock('../lib/reminders', () => ({ refreshReminder: async () => {} }));
jest.mock('../lib/usualSave', () => ({ ...jest.requireActual<object>('../lib/usualSave'), saveUsual: (u: unknown, sugar: unknown) => mockSave(u, sugar), undoUsual: (s: unknown) => mockUndo(s) }));
const { UsualRow } = require('../components/UsualRow') as typeof import('../components/UsualRow');

const cup = (id: string, back: number, extra: Partial<CupEntry> = {}): CupEntry => {
  const d = new Date();
  d.setDate(d.getDate() - back);
  return { id, createdAt: d.toISOString(), photoUri: null, method: 'filter', placeName: null, venueKind: 'home', notes: [], origin: null, score: 64, parts: { base: 64, effort: 0, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'x', ...extra };
};
const history = Array.from({ length: 21 }, (_, i) => cup(`h${i}`, i + 1));
const fresh = cup('new', 0);
const saved = (badges = '') => ({ result: { ok: true, id: 'new', badges }, score: 64, hash: entryHash(fresh), count: history.length + 1, at: Date.now(), before: {}, after: {} });
const addLabel = tr.usual.addLabel(`${tr.methods.filter} · ${tr.capture.home}`);

async function add() {
  const v = await render(<UsualRow entries={history} nowMs={Date.now()} />);
  const button = await screen.findByLabelText(addLabel);
  await fireEvent.press(button);
  await waitFor(() => expect(mockSave).toHaveBeenCalled());
  await v.rerender(<UsualRow entries={[fresh, ...history]} nowMs={Date.now()} />);
  return v;
}

describe('Her zamanki satırı', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockPush.mockClear();
    mockSave.mockReset();
    mockUndo.mockReset();
    mockSave.mockImplementation(async () => saved());
    mockUndo.mockResolvedValue(true);
  });

  it('az fincanda çıkmaz', async () => {
    await render(<UsualRow entries={history.slice(0, 5)} nowMs={Date.now()} />);
    expect(screen.queryByText(tr.usual.title)).toBeNull();
  });

  it('çift dokunuş tek fincan kaydeder; "Geri al" hemen basılırsa sayılmaz, sonra çalışır', async () => {
    let done: (v: unknown) => void = () => {};
    mockSave.mockImplementation(() => new Promise((r) => (done = r)));
    const v = await render(<UsualRow entries={history} nowMs={Date.now()} />);
    const button = await screen.findByLabelText(addLabel);
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ method: 'filter', where: { kind: 'home' } }), null);
    await act(async () => done(saved()));
    await v.rerender(<UsualRow entries={[fresh, ...history]} nowMs={Date.now()} />);
    await fireEvent.press(await screen.findByText(tr.usual.undo));
    expect(mockUndo).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 750));
    await fireEvent.press(screen.getByText(tr.usual.undo));
    await waitFor(() => expect(mockUndo).toHaveBeenCalledTimes(1));
    await v.rerender(<UsualRow entries={history} nowMs={Date.now()} />);
    expect(screen.queryByText(tr.usual.title)).toBeNull(); // bugün yeniden önerilmez
  });

  it('kayıttan sonra foto/yıldız düzenlemeyi açar; fincan değişince satır kalkar', async () => {
    const v = await add();
    expect(await screen.findByText(tr.usual.saved(64))).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.usual.addMore));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/new', params: { edit: 'new' } });
    await v.rerender(<UsualRow entries={[{ ...fresh, rating: 5 }, ...history]} nowMs={Date.now()} />);
    expect(screen.queryByText(tr.usual.undo)).toBeNull();
  });

  it('Türk kahvesinde son şeker satırda yazar ve kayda geçer', async () => {
    await render(<UsualRow entries={history.map((e) => ({ ...e, method: 'turkish', sugar: 'medium' }))} nowMs={Date.now()} />);
    const label = tr.usual.addLabel(`${tr.methods.turkish} · ${tr.turkish.sugar.medium} · ${tr.capture.home}`);
    await fireEvent.press(await screen.findByLabelText(label));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ method: 'turkish' }), 'medium'));
  });

  it('ardından başka fincan eklenince "Geri al" kalkar', async () => {
    const v = await add();
    expect(await screen.findByText(tr.usual.undo)).toBeTruthy();
    await v.rerender(<UsualRow entries={[cup('sonra', 0), fresh, ...history]} nowMs={Date.now()} />);
    expect(screen.queryByText(tr.usual.undo)).toBeNull();
  });

  it('başka soru kartı varken öneri susar, az önceki kayıt ve "Geri al" kalır', async () => {
    const v = await add();
    await v.rerender(<UsualRow entries={[fresh, ...history]} nowMs={Date.now()} quiet />);
    expect(await screen.findByText(tr.usual.undo)).toBeTruthy();
    await v.unmount();
    await render(<UsualRow entries={history} nowMs={Date.now()} quiet />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(tr.usual.title)).toBeNull();
  });

  it('yeni rozette formdaki kutlama ekranını açar', async () => {
    mockSave.mockImplementation(async () => saved('routine'));
    await add();
    await fireEvent.press(await screen.findByText(tr.usual.celebrate));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/result/[id]', params: { id: 'new', fresh: '1', badges: 'routine' } });
  });

  it('kapatınca o gün çıkmaz, ertesi gün çıkar', async () => {
    const v = await render(<UsualRow entries={history} nowMs={Date.now()} />);
    await fireEvent.press(await screen.findByLabelText(tr.usual.hide));
    expect(screen.queryByText(tr.usual.title)).toBeNull();
    await v.unmount();
    const w = await render(<UsualRow entries={history} nowMs={Date.now()} />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(tr.usual.title)).toBeNull();
    await w.rerender(<UsualRow entries={history} nowMs={Date.now() + 7 * 86_400_000} />);
    expect(screen.getByText(tr.usual.title)).toBeTruthy();
  });
});
