/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { tr } from '../i18n/tr';
import type { CupEntry } from '../lib/types';

// Yeni fincan ekranı: kamera adımı, kayıt ve yönlendirme sahte; form gerçek.
let mockParams: Record<string, string> = {};
const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock('../lib/reminders', () => ({ refreshReminder: () => {} }));
jest.mock('expo-router', () => ({
  router: { replace: (p: unknown) => mockReplace(p), back: () => mockBack(), push: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => {},
}));
const mockCreateCup = jest.fn<(f: unknown) => Promise<unknown>>();
const mockEditCup = jest.fn<(o: unknown, f: unknown) => Promise<boolean>>();
jest.mock('../lib/cupSave', () => ({
  ...jest.requireActual<object>('../lib/cupSave'),
  createCup: (f: unknown) => mockCreateCup(f),
  editCup: (o: unknown, f: unknown) => mockEditCup(o, f),
}));
let mockExisting: CupEntry | null = null;
let mockHistory: CupEntry[] = [];
jest.mock('../lib/storage', () => ({
  ...jest.requireActual<object>('../lib/storage'),
  getEntry: async () => mockExisting,
  loadEntries: async () => mockHistory,
}));
jest.mock('../lib/useAccess', () => ({ useAccess: () => null }));
jest.mock('../lib/coffeeCheckRunner', () => ({ coffeeCheckAvailable: async () => false, checkCoffeePhoto: async () => null }));
jest.mock('../components/CameraStep', () => {
  const { Pressable, Text } = require('react-native');
  return {
    CameraStep: ({ onSkip, onPhoto }: { onSkip: () => void; onPhoto: (u: string, w: number, d?: string | null) => void }) => (
      <>
        <Pressable onPress={onSkip}><Text>SKIP</Text></Pressable>
        <Pressable onPress={() => onPhoto('file:///p.jpg', 100)}><Text>PHOTO</Text></Pressable>
        <Pressable onPress={() => onPhoto('file:///y.jpg', 100, 'yesterday')}><Text>DUNKU</Text></Pressable>
      </>
    ),
  };
});

const NewCup = require('../app/new').default as () => React.JSX.Element;

async function toDetails() {
  await render(<NewCup />);
  await fireEvent.press(await screen.findByText('SKIP'));
  await screen.findByText(tr.capture.how);
}

describe('Yeni fincan', () => {
  beforeEach(() => {
    mockParams = {};
    mockExisting = null;
    mockHistory = [];
    mockReplace.mockClear();
    mockBack.mockClear();
    mockCreateCup.mockReset();
    mockEditCup.mockReset();
    mockCreateCup.mockResolvedValue({ ok: true, id: 'abc', badges: '' });
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  describe('hazır seçim ve mekan hafızası', () => {
    const past = (id: string, back: number, extra: Partial<CupEntry>): CupEntry => {
      const d = new Date();
      d.setDate(d.getDate() - back);
      return { id, createdAt: d.toISOString(), photoUri: null, method: 'filter', placeName: null, venueKind: 'home', notes: ['fruity'], origin: 'Kenya', note: 'özel', rating: 5, score: 60, parts: { base: 60, effort: 0, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'x', ...extra };
    };
    const usual = Array.from({ length: 14 }, (_, i) => past(`h${i}`, i + 2, {}));
    const odd = past('odd', 1, { method: 'milk', placeName: 'Moc', venueKind: 'independent', createdAt: new Date(Date.now() - 36 * 3_600_000).toISOString() });
    const save = async () => {
      await fireEvent.press(await screen.findByText(tr.capture.save));
      await waitFor(() => expect(mockCreateCup).toHaveBeenCalled());
      return mockCreateCup.mock.calls[0][0];
    };

    it('bu saatin alışkanlığı seçili gelir; önceki fincanın yıldızı, notu, menşei gelmez', async () => {
      mockHistory = [odd, ...usual];
      await toDetails();
      expect(await save()).toMatchObject({ method: 'filter', where: { kind: 'home' }, rating: null, note: '', notes: [], origin: '', when: 'now' });
    });
    it('alışkanlık belli değilse ve "dün" eklenirken son fincan seçili gelir', async () => {
      mockHistory = [odd, ...usual];
      mockParams = { when: 'yesterday' };
      await toDetails();
      expect(await save()).toMatchObject({ method: 'milk', where: { kind: 'place', name: 'Moc' } });
    });
    it('seçilen mekanın yıldızlarını sayısıyla gösterir; düzenlemede göstermez', async () => {
      mockHistory = [odd];
      await toDetails();
      expect(await screen.findByText(`${tr.placeMemory.title}: ${tr.methods.milk} ${tr.placeMemory.short(5, 1)}`)).toBeTruthy();
      await fireEvent.press(screen.getByText(tr.capture.home));
      expect(screen.queryByText(new RegExp(tr.placeMemory.title))).toBeNull();
    });
    it('düzenlemede fincanın kendi bilgileri kalır', async () => {
      mockHistory = [odd, ...usual];
      mockExisting = odd;
      mockParams = { edit: 'odd' };
      await render(<NewCup />);
      expect(await screen.findByDisplayValue('özel')).toBeTruthy();
      expect(screen.queryByText(new RegExp(tr.placeMemory.title))).toBeNull();
      mockEditCup.mockResolvedValue(true);
      await fireEvent.press(screen.getByText(tr.capture.saveChanges));
      await waitFor(() => expect(mockEditCup).toHaveBeenCalled());
      expect(mockEditCup.mock.calls[0][1]).toMatchObject({ method: 'milk', where: { kind: 'place', name: 'Moc' } });
    });
  });

  it('yöntem ve mekan seçilene kadar kaydet pasif', async () => {
    await toDetails();
    expect(screen.getByText(tr.capture.chooseMethod)).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.capture.chooseMethod));
    expect(mockCreateCup).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText(tr.methods.espresso));
    expect(screen.getByText(tr.capture.choosePlace)).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.capture.choosePlace));
    expect(mockCreateCup).not.toHaveBeenCalled();
  });

  it('yöntem + Evde seçip kaydedince createCup çağrılır ve sonuç ekranına gidilir', async () => {
    await toDetails();
    await fireEvent.press(screen.getByText(tr.methods.espresso));
    await fireEvent.press(screen.getByText(tr.capture.home));
    await fireEvent.press(screen.getByText(tr.capture.save));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(mockCreateCup).toHaveBeenCalledWith(expect.objectContaining({ method: 'espresso', where: { kind: 'home' }, when: 'now' }));
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/result/[id]', params: expect.objectContaining({ id: 'abc', fresh: '1' }) });
  });

  it('kayıt başarısızsa uyarı çıkar, yönlendirme olmaz', async () => {
    mockCreateCup.mockResolvedValue({ ok: false });
    await toDetails();
    await fireEvent.press(screen.getByText(tr.methods.espresso));
    await fireEvent.press(screen.getByText(tr.capture.home));
    await fireEvent.press(screen.getByText(tr.capture.save));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith(tr.capture.saveError));
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('?when=yesterday ile dün olarak kaydedilir', async () => {
    mockParams = { when: 'yesterday' };
    await toDetails();
    await fireEvent.press(screen.getByText(tr.methods.espresso));
    await fireEvent.press(screen.getByText(tr.capture.home));
    await fireEvent.press(screen.getByText(tr.capture.save));
    await waitFor(() => expect(mockCreateCup).toHaveBeenCalled());
    expect(mockCreateCup).toHaveBeenCalledWith(expect.objectContaining({ when: 'yesterday' }));
  });

  it('düzenleme modu alanları doldurur ve editCup çağırır', async () => {
    mockParams = { edit: 'c1' };
    mockExisting = {
      id: 'c1',
      createdAt: new Date().toISOString(),
      photoUri: null,
      method: 'espresso',
      placeName: null,
      venueKind: 'home',
      notes: [],
      origin: null,
      score: 70,
      parts: { base: 50, effort: 5, depth: 5, discovery: 5, selectivity: 5 },
      palateTypeId: 'fruity',
    } as CupEntry;
    mockEditCup.mockResolvedValue(true);
    await render(<NewCup />);
    expect(await screen.findByText(tr.capture.editTitle)).toBeTruthy();
    await fireEvent.press(await screen.findByText(tr.capture.saveChanges));
    await waitFor(() => expect(mockEditCup).toHaveBeenCalled());
    expect(mockEditCup).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'c1' }),
      expect.objectContaining({ method: 'espresso', where: { kind: 'home' }, dateChanged: false }),
    );
    expect(mockCreateCup).not.toHaveBeenCalled();
  });

  it('dünkü galeri fotoğrafı fincanı düne yazar; "Bugün içtim" ya da başka fotoğraf geri alır', async () => {
    await render(<NewCup />);
    await fireEvent.press(await screen.findByText('DUNKU'));
    expect(await screen.findByText(tr.capture.photoDayNow)).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.capture.photoDayNow));
    expect(screen.queryByText(tr.capture.photoDayNow)).toBeNull();
    await fireEvent.press(screen.getByLabelText(tr.capture.retake));
    await fireEvent.press(await screen.findByText('DUNKU'));
    await fireEvent.press(await screen.findByLabelText(tr.capture.retake));
    await fireEvent.press(await screen.findByText('PHOTO'));
    expect(screen.queryByText(tr.capture.photoDayNow)).toBeNull();
    await fireEvent.press(await screen.findByLabelText(tr.capture.retake));
    await fireEvent.press(await screen.findByText('DUNKU'));
    await fireEvent.press(await screen.findByText(tr.methods.espresso));
    await fireEvent.press(screen.getByText(tr.capture.home));
    await fireEvent.press(screen.getByText(tr.capture.save));
    await waitFor(() => expect(mockCreateCup).toHaveBeenCalledWith(expect.objectContaining({ when: 'yesterday' })));
  });

  it('fotoğraf bırakılınca seçtiği gün de geri alınır; seri kurtarmada fotoğraf günü değiştirmez', async () => {
    const v = await render(<NewCup />);
    await fireEvent.press(await screen.findByText('DUNKU'));
    await fireEvent.press(await screen.findByLabelText(tr.capture.retake));
    await fireEvent.press(await screen.findByText('SKIP'));
    expect(screen.queryByText(tr.capture.photoDayNow)).toBeNull();
    await fireEvent.press(await screen.findByText(tr.methods.espresso));
    await fireEvent.press(screen.getByText(tr.capture.home));
    await fireEvent.press(screen.getByText(tr.capture.save));
    await waitFor(() => expect(mockCreateCup).toHaveBeenCalledWith(expect.objectContaining({ when: 'now' })));
    await v.unmount();
    mockParams = { when: 'yesterday' };
    await render(<NewCup />);
    await fireEvent.press(await screen.findByText('DUNKU'));
    expect(await screen.findByText(tr.capture.how)).toBeTruthy();
    expect(screen.queryByText(tr.capture.photoDayNow)).toBeNull();
  });
});
