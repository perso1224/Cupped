/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import type { CupEntry } from '../lib/types';
import { upper } from '../i18n/tr';

let mockEntries: CupEntry[] = [];
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() },
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
}));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/reminders', () => ({ refreshReminder: async () => {} })); // yandaki fincan bölmesi (tablet) yükler
const History = require('../app/history').default as () => React.JSX.Element;

const cup = (id: string, createdAt: string, utcOffset: number, score: number) =>
  ({ id, createdAt, utcOffset, photoUri: null, method: 'espresso', placeName: null, venueKind: 'home', notes: [], origin: null, score, parts: { base: 50, effort: 0, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'fruity' }) as CupEntry;

it('batıya uçunca aynı günün fincanları tek başlıkta, içildiği yerin saatiyle görünür', async () => {
  // Tokyo 25 Mart 07:15 → Los Angeles 24 Mart 21:30 → 25 Mart 08:45
  mockEntries = [cup('c', '2025-03-25T15:45:00.000Z', -420, 71), cup('b', '2025-03-25T04:30:00.000Z', -420, 72), cup('a', '2025-03-24T22:15:00.000Z', 540, 73)];
  await render(<History />);
  const label = (d: number) => upper(new Date(2025, 2, d).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
  expect(await screen.findAllByText(label(25))).toHaveLength(1);
  expect(screen.getAllByText(label(24))).toHaveLength(1);
  for (const t of ['07:15', '21:30', '08:45']) expect(screen.getByText(t)).toBeTruthy();
});
