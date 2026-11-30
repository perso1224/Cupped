import { describe, expect, it } from 'vitest';
import { accessState, trialStart } from './access';

const now = new Date('2026-12-20T12:00:00');
const d = (s: string) => new Date(s);

describe('accessState', () => {
  it('yayın tarihi yoksa kapalı', () => {
    expect(accessState({ launch: null, start: d('2026-12-01'), subscribed: false, now }).kind).toBe('off');
  });
  it('abone her zaman açık', () => {
    expect(accessState({ launch: '2026-12-01', start: d('2026-11-01'), subscribed: true, now }).kind).toBe('subscribed');
  });
  it('yayından önce başlayan kurucu üye 1 yıl ücretsiz', () => {
    const a = accessState({ launch: '2026-12-10', start: d('2026-11-20T10:00:00'), subscribed: false, now });
    expect(a.kind).toBe('founder');
    expect(accessState({ launch: '2026-12-10', start: d('2026-11-20'), subscribed: false, now: d('2027-12-11T12:00:00') }).kind).toBe('expired');
  });
  it('14 günlük deneme ve bitişi', () => {
    const a = accessState({ launch: '2026-12-10', start: d('2026-12-15T12:00:00'), subscribed: false, now });
    expect(a).toMatchObject({ kind: 'trial', daysLeft: 9 });
    expect(accessState({ launch: '2026-12-10', start: d('2026-12-05T12:00:00'), subscribed: false, now }).kind).toBe('founder');
    expect(accessState({ launch: '2026-12-01', start: d('2026-12-05T12:00:00'), subscribed: false, now }).kind).toBe('expired');
  });
  it('henüz fincan yoksa deneme başlamamış', () => {
    expect(accessState({ launch: '2026-12-01', start: null, subscribed: false, now })).toMatchObject({ kind: 'trial', daysLeft: 14 });
  });
});

describe('trialStart', () => {
  it('kayıtlı an ile en eski fincanın erkenini alır', () => {
    expect(trialStart('2026-12-05T00:00:00.000Z', ['2026-12-03T00:00:00.000Z'])?.toISOString()).toBe('2026-12-03T00:00:00.000Z');
    expect(trialStart(null, [])).toBeNull();
  });
});
