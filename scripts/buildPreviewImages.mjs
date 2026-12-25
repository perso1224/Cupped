// Bağlantı önizleme resimlerini (docs/og-*.png, 1200x630) çizer. Yalnız metin ya da tasarım değişince çalıştır:
//   CHROME=/yol/chromium node scripts/buildPreviewImages.mjs
// WhatsApp bazen ortadaki kareyi kırpar: yazılar ortadaki 630 pikselde kalmalı. Resimde kişiye özel bilgi yok.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const chrome = process.env.CHROME;
if (!chrome) {
  console.error('CHROME ortam değişkenine Chromium yolunu yaz');
  process.exit(1);
}
const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const b64 = (p) => readFileSync(at(p)).toString('base64');
const font = (w, f) => `@font-face{font-family:F;font-weight:${w};src:url(data:font/ttf;base64,${b64(`node_modules/@expo-google-fonts/fraunces/${f}`)})}`;
const icon = `<img src="data:image/png;base64,${b64('docs/icon.png')}" alt="">`;

const rings = (cx, color) => [118, 86, 56].map((r) => `<circle cx="${cx}" cy="130" r="${r}" fill="none" stroke="${color}" stroke-width="9"/>`).join('') + `<circle cx="${cx}" cy="130" r="26" fill="${color}"/>`;
const home = (tagline) => `<div class="home">${icon}<h1>Cupped</h1><p>${tagline}</p></div>`;
const match = (title, sub) =>
  `<div class="match"><svg width="440" height="260">${rings(130, '#D98B2B')}${rings(310, '#1C1410')}</svg><h1>${title}</h1><p>${sub}</p><b>${icon}Cupped</b></div>`;

const images = {
  'og-tr.png': home('Her fincan bir damak kimliği'),
  'og-en.png': home('Every cup is a palate identity'),
  'og-uyum-tr.png': match('Kahve damağınız<br>uyuşuyor mu?', 'Üç soruya cevap ver, gör.'),
  'og-uyum-en.png': match('Do your coffee<br>tastes match?', 'Answer three questions to see.'),
};
const css = `${font(600, '600SemiBold/Fraunces_600SemiBold.ttf')}${font(700, '700Bold/Fraunces_700Bold.ttf')}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#FAF8F5;color:#1C1410;font-family:F;text-align:center;overflow:hidden}
body>div{height:630px;display:flex;flex-direction:column;align-items:center;justify-content:center}
h1{font-weight:700;line-height:1.08}p{font-weight:600;color:#9A5A18}
.home img{width:230px;height:230px;border-radius:53px}.home h1{font-size:112px;margin:22px 0 14px}.home p{font-size:42px}
.match h1{font-size:68px;margin:20px 0 12px}.match p{font-size:36px}
.match b{display:flex;align-items:center;gap:12px;font-size:32px;margin-top:24px}.match img{width:44px;height:44px;border-radius:10px}`;

const dir = mkdtempSync(join(tmpdir(), 'og-'));
for (const [name, body] of Object.entries(images)) {
  const html = join(dir, 'p.html');
  writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>${css}</style>${body}`);
  execFileSync(chrome, ['--headless', '--no-sandbox', '--hide-scrollbars', '--disable-lcd-text', '--force-device-scale-factor=1', '--window-size=1200,630', `--screenshot=${at(`docs/${name}`)}`, `file://${html}`], { stdio: 'ignore' });
  console.log(`docs/${name} ${(readFileSync(at(`docs/${name}`)).length / 1024).toFixed(1)} KB`);
}
rmSync(dir, { recursive: true });
