/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import { getPalateType } from '../lib/palate';
import type { CupEntry } from '../lib/types';

// Testi olmayan küçük ekranlar: Gizlilik, Damak Evrimi kartı, Pasaport sekmesi.
let mockEntries: CupEntry[] | null = [];
const mockPush = jest.fn();
const mockShare = jest.fn(async () => 'shared' as const);
jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  router: { push: (p: unknown) => mockPush(p), back: () => {}, canGoBack: () => true },
  useScrollToTop: () => {},
  useLocalSearchParams: () => ({ from: 'classic_master', to: 'acid_romantic' }),
  Redirect: () => null,
}));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/useProfile', () => ({ useProfile: () => ({ nickname: 'Berat', onboardedAt: '2026-01-01T00:00:00.000Z' }) }));
jest.mock('../lib/share', () => ({ shareViewSafely: (...a: unknown[]) => mockShare(...(a as [])) }));

const Privacy = require('../app/privacy').default as () => React.JSX.Element;
const Evolution = require('../app/evolution').default as () => React.JSX.Element;
const Passport = require('../app/(tabs)/passport').default as () => React.JSX.Element;

const cup = (id: string, over: Partial<CupEntry> = {}): CupEntry =>
  ({
    id,
    createdAt: '2026-03-10T12:00:00.000Z',
    photoUri: null,
    method: 'espresso',
    placeName: null,
    venueKind: 'home',
    notes: [],
    origin: null,
    score: 70,
    parts: { effort: 10, discovery: 0, depth: 5 },
    palateTypeId: 'pure_intensity',
    ...over,
  }) as CupEntry;

beforeEach(() => {
  mockPush.mockClear();
  mockShare.mockClear();
  mockEntries = [];
});

describe('Gizlilik', () => {
  it('başlık ve tüm maddeler görünür', async () => {
    await render(<Privacy />);
    expect(await screen.findByText(tr.privacy.title)).toBeTruthy();
    // Ücretsiz sürümde abonelik bölümü gösterilmez
    expect(screen.queryByText(tr.privacy.subscriptionHead, { exact: false })).toBeNull();
    for (const [head] of tr.privacy.items.filter(([h]) => h !== tr.privacy.subscriptionHead)) expect(screen.getByText(head, { exact: false })).toBeTruthy();
  });
});

describe('Damak Evrimi', () => {
  it('eski ve yeni damak tipi görünür; paylaş kartı paylaşır', async () => {
    await render(<Evolution />);
    expect(await screen.findByText(getPalateType('classic_master').name, { exact: false })).toBeTruthy();
    expect(screen.getByText(getPalateType('acid_romantic').name, { exact: false })).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.result.share, { exact: false }));
    await waitFor(() => expect(mockShare).toHaveBeenCalledTimes(1));
  });
});

describe('Pasaport', () => {
  it('fincan yokken açılır', async () => {
    await render(<Passport />);
    expect(await screen.findByText(tr.passport.title, { exact: false })).toBeTruthy();
  });
  it('gidilen mekan pasaportta listelenir', async () => {
    mockEntries = [cup('a', { placeName: 'Kafe Bir', venueKind: 'independent' }), cup('b', { method: 'filter', createdAt: '2026-03-11T12:00:00.000Z' })];
    await render(<Passport />);
    expect(await screen.findByText('Kafe Bir', { exact: false })).toBeTruthy();
  });
});
