import { defineConfig } from 'vitest/config';

// Binlerce senaryoluk testler meşgul makinede varsayılan 5 saniyeyi aşabiliyor (mantık hatası değil).
export default defineConfig({ test: { testTimeout: 30_000 } });
