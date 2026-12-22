import { beforeEach, describe, expect, it, vi } from 'vitest';

// reminders.ts: izin yardımcılarının kalan dalları. expo-notifications ve depolama sahte.

const state = { os: 'ios', metrics: {} as Record<string, unknown> };
const N = {
  setNotificationHandler: vi.fn(),
  setNotificationChannelAsync: vi.fn(),
  cancelAllScheduledNotificationsAsync: vi.fn(),
  scheduleNotificationAsync: vi.fn(),
  getPermissionsAsync: vi.fn(),
  requestPermissionsAsync: vi.fn(),
};
const store = {
  loadEntries: vi.fn(),
  loadSettings: vi.fn(),
  loadMetrics: vi.fn(),
  updateMetrics: vi.fn(),
  photoUrl: vi.fn(),
};

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return state.os;
    },
  },
}));
vi.mock('react', () => ({ useEffect: vi.fn() }));
vi.mock('expo-router', () => ({ router: { navigate: vi.fn(), push: vi.fn() } }));
vi.mock('expo-notifications', () => ({
  ...N,
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  DEFAULT_ACTION_IDENTIFIER: 'default',
}));
vi.mock('../../modules/cupped-widget', () => ({ CuppedWidget: null }));
vi.mock('./storage', () => store);
vi.mock('./notifyPlan', () => ({ notificationPlan: vi.fn(() => []), parseTarget: vi.fn(), targetHref: vi.fn() }));

let R: typeof import('./reminders');

beforeEach(async () => {
  vi.clearAllMocks();
  vi.resetModules();
  state.os = 'ios';
  state.metrics = { reminderEnabled: true };
  N.cancelAllScheduledNotificationsAsync.mockResolvedValue(undefined);
  N.getPermissionsAsync.mockResolvedValue({ granted: true });
  N.requestPermissionsAsync.mockResolvedValue({ granted: true });
  store.loadEntries.mockResolvedValue([]);
  store.loadSettings.mockResolvedValue({
    caffeineRef: 100,
    reminderHour: 20,
    reminderMinute: 0,
    notifyStreak: false,
    notifyWeekly: false,
    notifyMonthly: false,
    notifyComeback: false,
  });
  store.loadMetrics.mockImplementation(async () => state.metrics);
  store.updateMetrics.mockImplementation(async (fn: (m: Record<string, unknown>) => void) => fn(state.metrics));
  R = await import('./reminders');
});

describe('notificationPermission', () => {
  it('izin verilmişse ok', async () => {
    expect(await R.notificationPermission()).toBe('ok');
  });
  it('kalıcı reddedildiyse blocked', async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: false, status: 'denied', canAskAgain: false });
    expect(await R.notificationPermission()).toBe('blocked');
  });
  it('hiç sorulmadıysa ask (Android 13+ bunu "denied" bildirir)', async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: false, status: 'undetermined', canAskAgain: true });
    expect(await R.notificationPermission()).toBe('ask');
    N.getPermissionsAsync.mockResolvedValue({ granted: false, status: 'denied', canAskAgain: true });
    expect(await R.notificationPermission()).toBe('ask');
  });
  it('okunamazsa ok', async () => {
    N.getPermissionsAsync.mockRejectedValue(new Error('x'));
    expect(await R.notificationPermission()).toBe('ok');
  });
});

describe('ensureNotificationPermission', () => {
  it('izin zaten varsa sormadan true', async () => {
    expect(await R.ensureNotificationPermission()).toBe(true);
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
  });
  it('izin yoksa sorar; verilirse true', async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: false });
    expect(await R.ensureNotificationPermission()).toBe(true);
    expect(N.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });
  it('izin yoksa sorar; reddedilirse false', async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: false });
    N.requestPermissionsAsync.mockResolvedValue({ granted: false });
    expect(await R.ensureNotificationPermission()).toBe(false);
  });
  it('hata verirse false', async () => {
    N.getPermissionsAsync.mockRejectedValue(new Error('x'));
    expect(await R.ensureNotificationPermission()).toBe(false);
  });
  it('Android: önce kanal kurulur', async () => {
    state.os = 'android';
    await R.ensureNotificationPermission();
    expect(N.setNotificationChannelAsync).toHaveBeenCalledWith('reminders', expect.anything());
  });
});

describe('setReminderEnabled', () => {
  it('izin reddedilirse reminderEnabled=false yazılır ve false döner', async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: false });
    N.requestPermissionsAsync.mockResolvedValue({ granted: false });
    expect(await R.setReminderEnabled(true)).toBe(false);
    expect(state.metrics.reminderEnabled).toBe(false);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
  it('izin hatası verirse false döner, ayar yazılmaz', async () => {
    state.metrics = { reminderEnabled: true };
    N.getPermissionsAsync.mockRejectedValue(new Error('x'));
    expect(await R.setReminderEnabled(true)).toBe(false);
    expect(store.updateMetrics).not.toHaveBeenCalled();
  });
  it('izin verilirse true yazılır ve yeniden kurulur', async () => {
    state.metrics = { reminderEnabled: false };
    expect(await R.setReminderEnabled(true)).toBe(true);
    expect(state.metrics.reminderEnabled).toBe(true);
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
  });
  it('kapatırken izin sorulmaz', async () => {
    expect(await R.setReminderEnabled(false)).toBe(true);
    expect(state.metrics.reminderEnabled).toBe(false);
    expect(N.getPermissionsAsync).not.toHaveBeenCalledWith();
  });
});
