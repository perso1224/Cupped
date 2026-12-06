// Ekran testleri (jest-expo + Testing Library). Mantık testleri Vitest'te (*.test.ts); ekranlar __screens__/*.screen.tsx.
// Çalıştırma: npx jest
module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/src/**/__screens__/**/*.screen.tsx'],
  setupFiles: ['<rootDir>/src/__screens__/setup.tsx'],
};
