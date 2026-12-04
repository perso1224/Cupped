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
  const five = ['2026-11-20T10:00:00', '2026-11-21T10:00:00', '2026-11-22T10:00:00', '2026-11-23T10:00:00', '2026-11-24T10:00:00'];
  it('yayından önce en az 5 fincan ekleyen kurucu üye 1 yıl ücretsiz', () => {
    const a = accessState({ launch: '2026-12-10', start: d('2026-11-20T10:00:00'), entryDates: five, subscribed: false, now });
    expect(a.kind).toBe('founder');
    expect(accessState({ launch: '2026-12-10', start: d('2026-11-20'), entryDates: five, subscribed: false, now: d('2027-12-11T12:00:00') }).kind).toBe('expired');
  });
  it('yayından önce 5ten az fincan: deneme yayın gününde başlar', () => {
    const few = five.slice(0, 4);
    expect(accessState({ launch: '2026-12-10', start: d('2026-11-20T10:00:00'), entryDates: few, subscribed: false, now })).toMatchObject({ kind: 'trial', daysLeft: 4 });
    // yayın sonrası fincanlar kurucu sayısına girmez
    const mixed = [...few, '2026-12-12T10:00:00'];
    expect(accessState({ launch: '2026-12-10', start: d('2026-11-20T10:00:00'), entryDates: mixed, subscribed: false, now }).kind).toBe('trial');
    expect(accessState({ launch: '2026-12-10', start: d('2026-11-20T10:00:00'), entryDates: few, subscribed: false, now: d('2026-12-25T12:00:00') }).kind).toBe('expired');
  });
  it('14 günlük deneme ve bitişi', () => {
    const a = accessState({ launch: '2026-12-10', start: d('2026-12-15T12:00:00'), subscribed: false, now });
    expect(a).toMatchObject({ kind: 'trial', daysLeft: 9 });
    expect(accessState({ launch: '2026-12-01', start: d('2026-12-05T12:00:00'), subscribed: false, now }).kind).toBe('expired');
  });
  it('henüz fincan yoksa deneme başlamamış', () => {
    expect(accessState({ launch: '2026-12-01', start: null, subscribed: false, now })).toMatchObject({ kind: 'trial', daysLeft: 14 });
  });
});

describe('trialStart', () => {
  it('kayıtlı anı alır; fincan tarihleri (geçmişe eklenen, yedekten gelen) denemeyi kısaltmaz', () => {
    expect(trialStart('2026-12-05T00:00:00.000Z', ['2026-12-03T00:00:00.000Z'])?.toISOString()).toBe('2026-12-05T00:00:00.000Z');
  });
  it('kayıtlı an yoksa en eski fincan', () => {
    expect(trialStart(null, ['2026-12-04T00:00:00.000Z', '2026-12-03T00:00:00.000Z'])?.toISOString()).toBe('2026-12-03T00:00:00.000Z');
    expect(trialStart(null, [])).toBeNull();
  });
});
