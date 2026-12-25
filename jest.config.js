// Ekran testleri (jest-expo + Testing Library). Mantık testleri Vitest'te (*.test.ts); ekranlar __screens__/*.screen.tsx.
// Çalıştırma: npx jest
const preset = require('jest-expo/jest-preset');

// Telefondaki gibi React Compiler ile derlenir (app.json: experiments.reactCompiler). Derleyicisiz testler, derleyicinin
// sakladığı değerlerden doğan hataları göremiyordu (ör. ana sayfanın eski günde kalması, 22 Ara).
// Test dosyaları (__screens__) derleyiciye girmez: jest.mock fabrikaları derleyicinin eklediği değişkeni kabul etmez.
const transform = {};
for (const [pattern, t] of Object.entries(preset.transform)) {
  if (Array.isArray(t) && t[1]?.caller) {
    transform[`/__screens__/.*${pattern}`] = t;
    transform[pattern] = [t[0], { ...t[1], caller: { ...t[1].caller, supportsReactCompiler: true } }];
  } else transform[pattern] = t;
}

module.exports = {
  ...preset,
  transform,
  testMatch: ['<rootDir>/src/**/__screens__/**/*.screen.tsx'],
  // CI'da önbellek boş başlar; dosyanın ilk testi derlemeyi de bekler ve 5 sn'yi aşabilir (yayın boşuna dururdu).
  testTimeout: 30_000,
  setupFiles: [...(preset.setupFiles ?? []), '<rootDir>/src/__screens__/setup.tsx'],
};
