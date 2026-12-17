/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { tr } from '../i18n/tr';

// Abonelik sayfası: satın alma modülü sahte; sonuçlara göre uyarı / karşılama davranışı.
const mockLoadPlans = jest.fn(async (): Promise<unknown> => [
  { id: 'annual', price: '499,99 TL', perMonth: '41,67 TL' },
  { id: 'monthly', price: '79,99 TL', perMonth: null },
]);
const mockBuy = jest.fn(async (_id: string): Promise<string> => 'ok');
const mockRestore = jest.fn(async (): Promise<string> => 'none');
jest.mock('../lib/purchases', () => ({
  loadPlans: () => mockLoadPlans(),
  buy: (id: string) => mockBuy(id),
  restorePurchases: () => mockRestore(),
  purchasesAvailable: () => true,
}));
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: () => {}, replace: () => {}, canGoBack: () => true, push: () => {} },
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));
// Ücretsiz dönemde sayfa kapalı (PAYWALL_ENABLED false); bu testler sayfanın kendisini dener
const mockEnabled = { value: true };
jest.mock('../lib/access', () => {
  // Nesne yayma getter'ı bir kez değerlendirip sabitler: değer her okunuşta mockEnabled'dan gelsin diye defineProperty
  const m = { ...(jest.requireActual('../lib/access') as object), __esModule: true, PAYWALL_PREVIEW: true };
  Object.defineProperty(m, 'PAYWALL_ENABLED', { get: () => mockEnabled.value, enumerable: true });
  return m;
});
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('../lib/useEntries', () => ({ useEntries: () => [] }));
jest.mock('../lib/useProfile', () => ({ useProfile: () => null }));

const Paywall = require('../app/paywall').default as () => React.JSX.Element;

describe('Abonelik sayfası kapalıyken', () => {
  it('ücretsiz dönemde bağlantıyla açılsa da satın alma gösterilmez, ana sayfaya döner', async () => {
    mockEnabled.value = false;
    await render(<Paywall />);
    expect(mockRedirect).toHaveBeenCalledWith('/');
    expect(screen.queryByText(tr.premium.cta)).toBeNull();
    mockEnabled.value = true;
  });
});

describe('Abonelik sayfası', () => {
  let alert: ReturnType<typeof jest.spyOn>;
  beforeEach(() => {
    jest.restoreAllMocks();
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockLoadPlans.mockClear();
    mockBuy.mockReset().mockResolvedValue('ok');
    mockRestore.mockReset().mockResolvedValue('none');
  });

  it('iki plan ve fiyatları görünür, yıllık varsayılan seçili', async () => {
    await render(<Paywall />);
    expect(await screen.findByText('499,99 TL')).toBeTruthy();
    expect(screen.getByText('79,99 TL')).toBeTruthy();
    expect(screen.getByText(tr.premium.annual)).toBeTruthy();
    expect(screen.getByText(tr.premium.monthly)).toBeTruthy();
    expect(screen.getByText(tr.premium.cta)).toBeTruthy();
  });

  it('satın alma "ok" olunca karşılama gösterilir, uyarı çıkmaz', async () => {
    await render(<Paywall />);
    await screen.findByText('499,99 TL');
    await fireEvent.press(screen.getByText(tr.premium.cta));
    expect(await screen.findByText(tr.premium.welcomeTitle)).toBeTruthy();
    expect(mockBuy).toHaveBeenCalledWith('annual');
    expect(alert).not.toHaveBeenCalled();
  });

  it('aylık plan seçilince buy("monthly") çağrılır', async () => {
    await render(<Paywall />);
    await fireEvent.press(await screen.findByText(tr.premium.monthly));
    await fireEvent.press(screen.getByText(tr.premium.cta));
    await waitFor(() => expect(mockBuy).toHaveBeenCalledWith('monthly'));
  });

  it('satın alma iptal edilirse sessiz kalır', async () => {
    mockBuy.mockResolvedValue('cancelled');
    await render(<Paywall />);
    await screen.findByText('499,99 TL');
    await fireEvent.press(screen.getByText(tr.premium.cta));
    await waitFor(() => expect(mockBuy).toHaveBeenCalled());
    expect(alert).not.toHaveBeenCalled();
    expect(screen.queryByText(tr.premium.welcomeTitle)).toBeNull();
  });

  it('ağ hatasında internet uyarısı çıkar', async () => {
    mockBuy.mockResolvedValue('network');
    await render(<Paywall />);
    await screen.findByText('499,99 TL');
    await fireEvent.press(screen.getByText(tr.premium.cta));
    await waitFor(() => expect(alert).toHaveBeenCalledWith(tr.premium.network));
  });

  it('geri yüklemede abonelik yoksa mesaj gösterilir', async () => {
    await render(<Paywall />);
    await screen.findByText('499,99 TL');
    await fireEvent.press(screen.getByText(tr.premium.restore));
    await waitFor(() => expect(alert).toHaveBeenCalledWith(tr.premium.restoreNone(true)));
  });

  it('planlar yüklenemezse hata ve "yeniden dene" görünür', async () => {
    mockLoadPlans.mockResolvedValueOnce(null);
    await render(<Paywall />);
    expect(await screen.findByText(tr.premium.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByText(tr.premium.retry));
    expect(await screen.findByText('499,99 TL')).toBeTruthy();
  });
});
