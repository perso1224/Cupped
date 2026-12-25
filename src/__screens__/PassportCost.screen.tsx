/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import type { CupEntry } from '../lib/types';

const mockEntries = [{
  id: 'a', createdAt: new Date(2026, 2, 3, 9).toISOString(), photoUri: null, method: 'turkish', placeName: 'Petra', venueKind: 'independent',
  notes: [], origin: null, score: 60, parts: { base: 50, effort: 0, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'fruity',
}] as unknown as CupEntry[];
const mockFocus: (() => void)[] = [];
const mockBadges = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    router: { push: () => {} },
    useScrollToTop: () => {},
    useFocusEffect: (cb: () => void) => useEffect(() => { mockFocus.push(cb); return cb(); }, [cb]),
  };
});
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/useNow', () => ({ useNow: () => new Date(2026, 2, 4, 9).getTime() }));
jest.mock('../lib/progress', () => {
  const real = jest.requireActual<typeof import('../lib/progress')>('../lib/progress');
  return { ...real, badgeProgress: (...x: Parameters<typeof real.badgeProgress>) => { mockBadges(); return real.badgeProgress(...x); } };
});
const { PassportView } = require('../components/PassportView') as typeof import('../components/PassportView');

it('pasaport: damgalar okununca ve sekmeye dönünce rozetler (tüm geçmiş) yeniden hesaplanmaz', async () => {
  await render(<PassportView header={null} />);
  await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  for (const f of [...mockFocus]) await act(async () => { f(); await new Promise((r) => setTimeout(r, 50)); });
  expect(mockBadges).toHaveBeenCalledTimes(1);
});
