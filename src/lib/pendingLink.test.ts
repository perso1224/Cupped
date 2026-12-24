import { expect, it } from 'vitest';
import { rememberMatchLink, takeMatchCode } from './pendingLink';

it('uyum bağlantısındaki kod bir kez verilir', () => {
  rememberMatchLink('cupped://match?code=975-2NQ');
  expect(takeMatchCode()).toBe('975-2NQ');
  expect(takeMatchCode()).toBeNull();
});
it('başka bağlantılar ve bozuk kod yok sayılır', () => {
  rememberMatchLink('/new?from=widget');
  rememberMatchLink('/match');
  rememberMatchLink('/match?code=%E0%A4%A');
  expect(takeMatchCode()).toBeNull();
});
