import { expect, it, jest } from '@jest/globals';

import { keepBreadcrumb } from '../lib/crashReport';

// Rapor kütüphanesi testte yüklenmez; yalnız hangi izlerin rapora gireceği sınanır.
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), wrap: (x: unknown) => x, captureException: jest.fn() }));

it('dokunulan yazı (mekan adı, not) ve ağ adresi çökme raporuna girmez', () => {
  for (const category of ['touch', 'ui.multiClick', 'fetch', 'xhr', 'http']) expect(keepBreadcrumb({ category })).toBeNull();
});

it('diğer izler kalır', () => {
  const b = { category: 'navigation' };
  expect(keepBreadcrumb(b)).toBe(b);
});
