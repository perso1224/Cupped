import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, normalizeSettings, timeLabel } from './settings';

describe('ayarlar', () => {
  it('boş/bozuk veri varsayılanlara döner', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ reminderHour: 99, haptics: 'evet', caffeineRef: '300' })).toEqual({
      ...DEFAULT_SETTINGS,
      caffeineRef: 300,
    });
  });
  it('saat etiketi', () => {
    expect(timeLabel(9, 0)).toBe('09:00');
    expect(timeLabel(20, 30)).toBe('20:30');
  });
});

describe('timeLabel dil', () => {
  it('Türkçe 24 saat, İngilizce 12 saat', async () => {
    const { timeLabel } = await import('./settings');
    expect(timeLabel(20, 30, 'tr')).toBe('20:30');
    expect(timeLabel(9, 0, 'tr')).toBe('09:00');
    expect(timeLabel(20, 30, 'en')).toBe('8:30 PM');
    expect(timeLabel(0, 5, 'en')).toBe('12:05 AM');
    expect(timeLabel(12, 0, 'en')).toBe('12:00 PM');
  });
});
