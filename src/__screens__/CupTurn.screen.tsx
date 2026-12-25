/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import type { CupEntry } from '../lib/types';
import { colors } from '../theme';

let mockReduced = false;
jest.mock('../components/motion', () => ({ ...jest.requireActual<object>('../components/motion'), useReducedMotion: () => mockReduced }));
const { CupTurn } = require('../components/CupTurn') as typeof import('../components/CupTurn');

const cups = Array.from({ length: 5 }, (_, i) => ({
  id: `p${i}`, createdAt: new Date(2026, 2, 3 + i, 9).toISOString(), photoUri: null, method: 'turkish', placeName: 'Petra', venueKind: 'independent',
  notes: [], origin: null, score: 60, parts: { base: 50, effort: 0, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'fruity',
})) as CupEntry[];
const wait = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const visitLine = 'Petra: bu, 5. fincanın.';

describe.each([false, true])('Fincanı kapat (hareketi azalt: %s)', (reduced) => {
  beforeEach(async () => {
    jest.useFakeTimers();
    mockReduced = reduced;
    await AsyncStorage.clear();
  });

  it('düğmeyle: kapat, bekle, kaldır, cümleyi oku; ikinci kez başka cümle', async () => {
    const onClose = jest.fn();
    const v = await render(<CupTurn visible entry={cups[4]} all={cups} onClose={onClose} />);
    await wait(50);
    await fireEvent.press(screen.getByText(tr.cupTurn.close));
    await wait(700);
    expect(screen.getByText(tr.cupTurn.wait)).toBeTruthy();
    expect(screen.queryByText(visitLine)).toBeNull();
    await wait(1600);
    await fireEvent.press(screen.getByText(tr.cupTurn.lift));
    await wait(1500);
    expect(screen.getByText(visitLine)).toBeTruthy();
    expect(JSON.parse((await AsyncStorage.getItem('cupped.turnShown.v1'))!)).toEqual(['p4|visit']);
    await fireEvent.press(screen.getByText(tr.result.done));
    expect(onClose).toHaveBeenCalled();
    await v.unmount();

    await render(<CupTurn visible entry={cups[4]} all={cups} onClose={onClose} />);
    await wait(50);
    await fireEvent.press(screen.getByText(tr.cupTurn.close));
    await wait(700);
    await wait(1600);
    await fireEvent.press(screen.getByText(tr.cupTurn.lift));
    await wait(1500);
    expect(screen.queryByText(visitLine)).toBeNull();
    expect(screen.getByText(tr.cupTurn.kicker)).toBeTruthy();
  });

  // Açılıştaki kıpırdanma (700. ms) dönmekte olan fincanı durdurup ekranı "dönüyor"da kilitliyordu
  it('açılır açılmaz kapatılırsa da kapanır ve kaldırılabilir', async () => {
    await render(<CupTurn visible entry={cups[4]} all={cups} onClose={jest.fn()} />);
    await wait(695); // taklit native animasyon 16 ms sürer: dönüş tam kıpırdanmanın başına denk gelsin
    await fireEvent.press(screen.getByText(tr.cupTurn.close));
    await wait(700);
    expect(screen.getByText(tr.cupTurn.wait)).toBeTruthy();
    await wait(1600);
    await fireEvent.press(screen.getByText(tr.cupTurn.lift));
    await wait(1500);
    expect(screen.getByText(visitLine)).toBeTruthy();
  });

  it('kapanış geçişinde arkada beyaz değil tema rengi kalır', async () => {
    const v = await render(<CupTurn visible entry={cups[4]} all={cups} onClose={jest.fn()} />);
    expect(v.container.queryAll((n) => n.props.backdropColor === colors.bg).length).toBeGreaterThan(0);
  });
});
