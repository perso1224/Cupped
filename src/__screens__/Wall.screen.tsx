/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import type { CupEntry } from '../lib/types';
import { computePalateTypeId, getPalateType } from '../lib/palate';

// Fincan Duvarı: kayıtlar ve damak kodu sahte; "şimdi" sabit (2026-12-06).
let mockEntries: CupEntry[] | null = [];
jest.mock('expo-router', () => ({
  router: { push: () => {}, back: () => {}, replace: () => {} },
  useLocalSearchParams: () => ({}),
  useScrollToTop: () => {},
}));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/cupColors', () => ({
  useCupColors: (list: { photoUri: string | null }[], active: boolean) => {
    const total = list.filter((e) => e.photoUri).length;
    return active ? { colors: total > 1 ? ['#603010'] : [], done: total, total, busy: false } : { colors: [], done: 0, total, busy: total > 0 };
  },
}));
jest.mock('../lib/useDamakCode', () => ({ useDamakCode: () => null }));

const Wall = require('../app/wall').default as () => React.JSX.Element;

function cup(id: string, createdAt: string, score = 70): CupEntry {
  return {
    id,
    createdAt,
    photoUri: null,
    method: 'espresso',
    placeName: null,
    venueKind: 'home',
    notes: ['fruity'],
    origin: null,
    score,
    parts: { base: 50, effort: 5, depth: 5, discovery: 5, selectivity: 5 },
    palateTypeId: 'fruity',
  } as CupEntry;
}

describe('Fincan Duvarı', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    jest.setSystemTime(new Date(2026, 11, 6, 12, 0, 0));
    mockEntries = [];
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('fincan yokken boş duvar ve açıklama gösterilir', async () => {
    await render(<Wall />);
    expect(screen.getByText(tr.wall.title)).toBeTruthy();
    expect(screen.getByText('2026')).toBeTruthy();
    expect(screen.getByText(tr.wall.sub(0, 0))).toBeTruthy();
    expect(screen.getByText(tr.wall.empty)).toBeTruthy();
  });

  it('sabit tarihli fincanlar fincan ve gün sayısını verir (aynı gün tek gün)', async () => {
    mockEntries = [
      cup('a', new Date(2026, 2, 10, 9).toISOString()),
      cup('b', new Date(2026, 2, 10, 18).toISOString(), 90), // aynı gün
      cup('c', new Date(2026, 5, 1, 9).toISOString()),
    ];
    await render(<Wall />);
    expect(screen.getByText(tr.wall.sub(3, 2))).toBeTruthy();
    expect(screen.queryByText(tr.wall.empty)).toBeNull();
  });

  it('damak tipi Damak Kartı ve ana sayfadakiyle aynı (yalnız bu yıla bakan ayrı hesap değil)', async () => {
    // Geçen yıl çok espresso, bu yıl az filtre: yıl hesabı başka tip verirdi
    const old = Array.from({ length: 8 }, (_, i) => ({ ...cup(`o${i}`, new Date(2025, 5, 1 + i, 9).toISOString()), notes: [] }));
    const recent = Array.from({ length: 2 }, (_, i) => ({ ...cup(`n${i}`, new Date(2026, 3, 1 + i, 9).toISOString()), method: 'filter' as const, notes: [] }));
    mockEntries = [...old, ...recent];
    await render(<Wall />);
    expect(screen.getByText(getPalateType(computePalateTypeId(mockEntries)).name)).toBeTruthy();
  });

  it('renk posteri yalnız fotoğraflı yılda açılır; seçilemeyen fincan sayısı söylenir', async () => {
    mockEntries = [cup('a', new Date(2026, 2, 10, 9).toISOString())];
    const { unmount } = await render(<Wall />);
    expect(screen.queryByText(tr.wall.viewColors)).toBeNull();
    await unmount();
    mockEntries = ['a', 'b', 'c'].map((id) => ({ ...cup(id, new Date(2026, 2, 10, 9).toISOString()), photoUri: `cups/${id}.jpg` }));
    await render(<Wall />);
    await fireEvent.press(screen.getByText(tr.wall.viewColors));
    expect(screen.getByText(tr.wall.colorTitle(2026))).toBeTruthy();
    expect(screen.getByText(tr.wall.colorCount(1))).toBeTruthy();
    expect(screen.getByText(tr.wall.colorSkipped(2))).toBeTruthy();
  });
});
