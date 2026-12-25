// Web uyum ve "Kahve kişiliğin ne?" sayfalarının ortak betiğini (docs/uyum.js) uygulamanın kendi kaynağından üretir.
//   node scripts/buildMatchPage.mjs          üretir
//   node scripts/buildMatchPage.mjs --check  yazmaz; dosya eskiyse hata verir (matchPage.test.ts kullanır)
// rolldown, vitest ile birlikte zaten kurulu (ek paket yok).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

process.env.NODE_ENV = 'test'; // lang.ts: metinler Türkçe okunur (İngilizcesi ayrıca en.ts'ten)
const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));

async function bundle(input, options, output) {
  const b = await rolldown({ input: at(input), platform: 'browser', ...options });
  const { output: out } = await b.generate(output);
  await b.close();
  return out[0].code;
}

const stringsCode = await bundle('src/web/matchStrings.ts', { platform: 'node' }, { format: 'esm' });
const { MATCH_PAGE_STRINGS } = await import(`data:text/javascript,${encodeURIComponent(stringsCode)}`);

// Sayfada uygulamanın dil seçimi kullanılmaz (dili sayfa belirler): sabitlenir, İngilizce veri dosyası pakete girmez
const fixedLang = {
  name: 'fixed-lang',
  load(id) {
    if (id.endsWith('/src/i18n/lang.ts')) return "export const LANG = 'tr'; export const LOCALE = 'tr-TR'; export const HOUR = '2-digit';";
  },
};
const page = await bundle(
  'src/web/matchPage.ts',
  { plugins: [fixedLang], transform: { target: 'es2020', define: { __STRINGS__: JSON.stringify(MATCH_PAGE_STRINGS) } } },
  { format: 'iife', minify: true },
);
const text = `// Üretilmiş dosya, elle değiştirme: node scripts/buildMatchPage.mjs\n${page.trimEnd()}\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(at('docs/uyum.js'), 'utf8') !== text) {
    console.error('docs/uyum.js eski: node scripts/buildMatchPage.mjs');
    process.exit(1);
  }
} else {
  writeFileSync(at('docs/uyum.js'), text);
  console.log(`docs/uyum.js ${(page.length / 1024).toFixed(1)} KB`);
}
