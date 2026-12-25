/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { tr } from '../i18n/tr';
import { compatibility, encodeProfile, tasteProfile, type TasteProfile } from '../lib/match';
import { starterTasteProfile } from '../lib/onboarding';
import { computePalateTypeId } from '../lib/palate';
import { pctText } from '../lib/progress';
import type { CupEntry } from '../lib/types';

// Damak Uyumu: kayıtlar sahte, kamera sahte; arkadaş kodu match.ts ile üretilir.
let mockEntries: CupEntry[] | null = [];
let mockParams: { code?: string } = {};
let mockPermission: { granted: boolean; canAskAgain: boolean } | null = null;
const mockRequest = jest.fn<() => Promise<{ granted: boolean }>>();
jest.mock('expo-router', () => ({
  router: { push: () => {}, back: () => {}, replace: () => {} },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-camera', () => {
  const { View } = require('react-native');
  return { CameraView: View, useCameraPermissions: () => [mockPermission, mockRequest] };
});
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/useProfile', () => ({
  useProfile: () => ({ starterTypeId: 'classic_master', usualPlace: 'home', favMethod: 'filter', notes: ['chocolate', 'nutty'] }),
}));

const Match = require('../app/match').default as () => React.JSX.Element;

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

const friend: TasteProfile = {
  typeId: 'pure_intensity',
  notes: ['bold', 'chocolate'],
  methods: { espresso: 3, filter: 0, coldbrew: 0, milk: 1, turkish: 0 },
  home: 1,
  cafe: 2,
};

describe('Damak Uyumu', () => {
  beforeEach(() => {
    mockEntries = [cup('a')];
    mockParams = {};
    mockPermission = { granted: false, canAskAgain: true };
    mockRequest.mockReset();
  });

  it('kendi kodunu ve arkadaş kodu alanını gösterir', async () => {
    await render(<Match />);
    expect(screen.getByText(tr.match.title)).toBeTruthy();
    expect(screen.getByText(tr.match.myCode)).toBeTruthy();
    expect(screen.getByLabelText(tr.match.friendCode)).toBeTruthy();
    expect(screen.queryByText(tr.match.noCode)).toBeNull();
  });

  it('geçerli arkadaş kodu uyum sonucu gösterir', async () => {
    await render(<Match />);
    await fireEvent.changeText(screen.getByLabelText(tr.match.friendCode), encodeProfile(friend));
    await fireEvent.press(screen.getByText(tr.match.find));
    expect(await screen.findByText(tr.match.shareResult)).toBeTruthy();
    expect(screen.queryByText(tr.match.invalid)).toBeNull();
  });

  it('geçersiz kodda hata gösterilir, sonuç çıkmaz', async () => {
    await render(<Match />);
    await fireEvent.changeText(screen.getByLabelText(tr.match.friendCode), 'ABC-DEF');
    await fireEvent.press(screen.getByText(tr.match.find));
    expect(await screen.findByText(tr.match.invalid)).toBeTruthy();
    expect(screen.queryByText(tr.match.shareResult)).toBeNull();
  });

  it('ekran açıkken yeni bağlantı gelirse yeni kod karşılaştırılır', async () => {
    mockParams = { code: 'ABC-DEF' };
    const r = await render(<Match />);
    expect(await screen.findByText(tr.match.invalid)).toBeTruthy();
    mockParams = { code: encodeProfile(friend) };
    await r.rerender(<Match />);
    expect(await screen.findByText(tr.match.shareResult)).toBeTruthy();
    expect(screen.queryByText(tr.match.invalid)).toBeNull();
  });

  it('fincan yokken davetle gelen, anketinden ilk tahminle uyumunu görür', async () => {
    mockEntries = [];
    mockParams = { code: encodeProfile(friend) };
    await render(<Match />);
    expect(await screen.findByText(tr.match.shareResult)).toBeTruthy();
    expect(screen.getAllByText(tr.match.guessNote)).toHaveLength(2);
  });

  it('fincanlar okunurken ilk tahminle uyum hesaplanmaz; okununca gerçek zevkle hesaplanır', async () => {
    mockEntries = null;
    mockParams = { code: encodeProfile(friend) };
    const r = await render(<Match />);
    expect(screen.queryByText(tr.match.shareResult)).toBeNull();
    mockEntries = [cup('a')];
    await r.rerender(<Match />);
    expect(await screen.findByText(tr.match.shareResult)).toBeTruthy();
    expect(screen.queryByText(tr.match.guessNote)).toBeNull();
    expect(screen.getAllByText(/hâlâ bir tahmin/).length).toBeGreaterThan(0); // 5 fincandan önce Profil de "tahmin" der
  });

  it('ekran açıkken fincanlar gelirse (eşitleme) kart ilk tahminin yüzdesinde kalmaz', async () => {
    mockEntries = [];
    mockParams = { code: encodeProfile(friend) };
    const r = await render(<Match />);
    const guess = compatibility({ ...starterTasteProfile({ usualPlace: 'home', favMethod: 'filter', notes: ['chocolate', 'nutty'] }), typeId: 'classic_master' }, friend).pct;
    expect(await screen.findByText(pctText(guess))).toBeTruthy();
    mockEntries = [cup('a')];
    await r.rerender(<Match />);
    const real = compatibility(tasteProfile(mockEntries, computePalateTypeId(mockEntries))!, friend).pct;
    expect(real).not.toBe(guess);
    expect(screen.getByText(pctText(real))).toBeTruthy();
    expect(screen.queryByText(pctText(guess))).toBeNull();
  });

  it('fincanlar okunurken "önce fincan ekle" denmez', async () => {
    mockEntries = null;
    mockParams = { code: encodeProfile(friend) };
    await render(<Match />);
    expect(screen.queryByText(tr.match.noCodeInvited)).toBeNull();
    expect(screen.queryByText(tr.match.noCode)).toBeNull();
  });

  it('kamera izni reddedilirse tarayıcı açılmaz', async () => {
    mockRequest.mockResolvedValue({ granted: false });
    await render(<Match />);
    await fireEvent.press(screen.getByText(tr.match.scan));
    expect(mockRequest).toHaveBeenCalled();
    expect(screen.queryByText(tr.match.scanTitle)).toBeNull();
  });
});
