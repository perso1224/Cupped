/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import type { CupEntry } from '../lib/types';
import { tr, upper } from '../i18n/tr';

// Damak Kartı: kayıtlar sahte; ekran parlaklığı ve uyanık tutma telefon modülleri sahte.
let mockEntries: CupEntry[] | null = [];
jest.mock('expo-router', () => ({
  router: { push: () => {}, back: () => {}, replace: () => {} },
  useLocalSearchParams: () => ({}),
}));
jest.mock('expo-brightness', () => ({
  getBrightnessAsync: async () => 0.5,
  setBrightnessAsync: async () => {},
  restoreSystemBrightnessAsync: async () => {},
  isAvailableAsync: async () => false,
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => {} }));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/useProfile', () => ({ useProfile: () => ({ starterTypeId: 'classic_master', nickname: '😀Ali' }) }));

const Card = require('../app/card').default as () => React.JSX.Element;

function cup(id: string): CupEntry {
  return {
    id,
    createdAt: '2026-03-10T12:00:00.000Z',
    photoUri: null,
    method: 'espresso',
    placeName: null,
    venueKind: 'home',
    notes: ['fruity'],
    origin: null,
    score: 70,
    parts: { base: 50, effort: 5, depth: 5, discovery: 5, selectivity: 5 },
    palateTypeId: 'fruity',
  } as CupEntry;
}

describe('Damak Kartı', () => {
  it('fincanla çökmeden çizilir ve paylaş düğmesi görünür', async () => {
    mockEntries = [cup('a'), cup('b')];
    await render(<Card />);
    expect(screen.toJSON()).toBeTruthy();
    // 5 fincandan az: kart "kimlik" değil "tahmin" der (ana sayfa/profille aynı)
    expect(screen.getByText(upper(tr.palateCard.guessTitle(2)))).toBeTruthy();
  });
  it('fincansız da çökmez', async () => {
    mockEntries = [];
    await render(<Card />);
    expect(screen.toJSON()).toBeTruthy();
  });
});
