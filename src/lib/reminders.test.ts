import { beforeEach, describe, expect, it, vi } from 'vitest';

// Yerel bildirim kurulumu: izin, tercihler ve sıralı çalışma. expo-notifications ve depolama sahte.

const state = { os: 'ios', granted: true, requestGranted: true, daily: true, notifyOthers: false, metrics: {} as Record<string, unknown> };
const N = {
  setNotificationHandler: vi.fn(),
  setNotificationChannelAsync: vi.fn(),
  cancelAllScheduledNotificationsAsync: vi.fn(),
  scheduleNotificationAsync: vi.fn(),
  getPermissionsAsync: vi.fn(),
  requestPermissionsAsync: vi.fn(),
  dismissAllNotificationsAsync: vi.fn(),
};
const store = {
  loadEntries: vi.fn(),
  loadSettings: vi.fn(),
  loadMetrics: vi.fn(),
  updateMetrics: vi.fn(),
  photoUrl: vi.fn(),
};
const plan = vi.fn();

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
vi.mock('./notifyPlan', () => ({ notificationPlan: plan, parseTarget: vi.fn(), targetHref: vi.fn() }));

const settings = (over: object = {}) => ({
  caffeineRef: 100,
  reminderHour: 20,
  reminderMinute: 0,
  notifyStreak: false,
  notifyWeekly: false,
  notifyMonthly: false,
  notifyComeback: false,
  ...over,
});
const item = (i: number) => ({ kind: 'daily', at: new Date(2026, 0, 1 + i, 20), title: `t${i}`, body: `b${i}`, target: { route: 'new' } });

let R: typeof import('./reminders');

beforeEach(async () => {
  vi.clearAllMocks();
  vi.resetModules();
  state.os = 'ios';
  state.metrics = { reminderEnabled: true };
  N.cancelAllScheduledNotificationsAsync.mockResolvedValue(undefined);
  N.scheduleNotificationAsync.mockResolvedValue('id');
  N.getPermissionsAsync.mockResolvedValue({ granted: true });
  N.requestPermissionsAsync.mockResolvedValue({ granted: true });
  store.loadEntries.mockResolvedValue([]);
  store.loadSettings.mockResolvedValue(settings());
  store.loadMetrics.mockImplementation(async () => state.metrics);
  store.updateMetrics.mockImplementation(async (fn: (m: Record<string, unknown>) => void) => fn(state.metrics));
  plan.mockReturnValue([item(0), item(1), item(2)]);
  R = await import('./reminders');
});

describe('refreshReminder', () => {
  it('tüm tercihler kapalıysa hepsini iptal eder, hiçbir şey kurmaz, izin sormaz', async () => {
    state.metrics = { reminderEnabled: false };
    await R.refreshReminder();
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(N.getPermissionsAsync).not.toHaveBeenCalled();
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('izin yoksa iptal eder ama kurmaz', async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: false });
    await R.refreshReminder();
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('bir bildirim kurulamazsa diğerleri yine kurulur', async () => {
    N.scheduleNotificationAsync.mockRejectedValueOnce(new Error('past date'));
    await R.refreshReminder();
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(3);
  });

  it('izin varsa plandaki her madde için bir bildirim kurar', async () => {
    await R.refreshReminder();
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(3);
    const ids = N.scheduleNotificationAsync.mock.calls.map((c) => c[0].identifier);
    expect(new Set(ids).size).toBe(3);
    expect(N.scheduleNotificationAsync.mock.calls[1][0].content).toMatchObject({ title: 't1', body: 'b1' });
    expect(N.cancelAllScheduledNotificationsAsync.mock.invocationCallOrder[0]).toBeLessThan(
      N.scheduleNotificationAsync.mock.invocationCallOrder[0],
    );
  });

  it('günlük kapalı olsa da başka tercih açıksa planı kurar', async () => {
    state.metrics = { reminderEnabled: false };
    store.loadSettings.mockResolvedValue(settings({ notifyWeekly: true }));
    await R.refreshReminder();
    expect(plan).toHaveBeenCalled();
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(3);
  });

  it('Android: kanal kurulur', async () => {
    state.os = 'android';
    await R.refreshReminder();
    expect(N.setNotificationChannelAsync).toHaveBeenCalledWith('reminders', expect.anything());
  });

  it('hata sessizce yutulur', async () => {
    N.cancelAllScheduledNotificationsAsync.mockRejectedValue(new Error('x'));
    await expect(R.refreshReminder()).resolves.toBeUndefined();
  });

  it('eşzamanlı çağrılar sırayla çalışır (iç içe girmez)', async () => {
    const log: string[] = [];
    let n = 0;
    store.loadEntries.mockImplementation(async () => {
      const id = ++n;
      log.push(`start${id}`);
      await new Promise((r) => setTimeout(r, 5));
      log.push(`end${id}`);
      return [];
    });
    await Promise.all([R.refreshReminder(), R.refreshReminder(), R.refreshReminder()]);
    expect(log).toEqual(['start1', 'end1', 'start2', 'end2', 'start3', 'end3']);
  });
});

describe('setReminderEnabled', () => {
  it('izin reddedilirse reminderEnabled=false saklar ve false döner', async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: false });
    N.requestPermissionsAsync.mockResolvedValue({ granted: false });
    expect(await R.setReminderEnabled(true)).toBe(false);
    expect(state.metrics.reminderEnabled).toBe(false);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('izin verilirse saklar, yeniden kurar ve true döner', async () => {
    state.metrics = { reminderEnabled: false };
    N.getPermissionsAsync.mockResolvedValue({ granted: false });
    N.requestPermissionsAsync.mockResolvedValue({ granted: true });
    N.getPermissionsAsync.mockResolvedValueOnce({ granted: false }).mockResolvedValue({ granted: true });
    expect(await R.setReminderEnabled(true)).toBe(true);
    expect(state.metrics.reminderEnabled).toBe(true);
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(3);
  });

  it('kapatırken izin sorulmaz, bildirimler iptal olur', async () => {
    expect(await R.setReminderEnabled(false)).toBe(true);
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(state.metrics.reminderEnabled).toBe(false);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
  });
});

describe('cancelReminders', () => {
  it('planlı bildirimleri temizler', async () => {
    await R.cancelReminders();
    expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
  });

  it('gelmiş bildirimleri de kaldırır (veri/hesap silindi)', async () => {
    await R.cancelReminders();
    expect(N.dismissAllNotificationsAsync).toHaveBeenCalled();
  });
  it('iptal hatası yutulur', async () => {
    N.cancelAllScheduledNotificationsAsync.mockRejectedValue(new Error('x'));
    await expect(R.cancelReminders()).resolves.toBeUndefined();
  });
});
