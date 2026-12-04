// Kayıt karelerini 1080x1920 dikey videoya dönüştürür (başlıklar, sayaç, yakınlaştırma, kapanış kartı).
const { chromium } = require('playwright');
const fs = require('fs');
const { execFileSync } = require('child_process');
const S = process.env.S;
const name = process.argv[2];
const only = process.argv[3]; // "preview": yalnız birkaç kare
const FPS = 30;
const marks = JSON.parse(fs.readFileSync(`${S}/rec/${name}/marks.json`, 'utf8'));
const s = (k) => marks[k] / FPS;
const rec = marks.end / FPS;
const END = 2.6;

const CONFIGS = {
  fast: {
    heads: [
      { from: 0, to: s('stop') + 0.9, html: 'Kahveni<br><em>5 saniyede</em> kaydet.' },
      { from: s('stop') + 0.9, to: null, html: 'Her fincan<br>bir <em>skor</em> kazanır.' },
    ],
    timer: { show: s('start') - 0.4, start: s('start'), stop: s('stop') + 0.1, hide: s('stop') + 0.8 },
    zooms: [{ at: s('stop') + 0.6, dur: 0.7, z: 1.1, x: 0.5, y: 0.42, until: rec - 0.6 }],
  },
  palate: {
    heads: [
      { from: 0, to: s('detail'), html: '<em>Damak tipin</em> ne?', sub: 'Kahve seçimlerin seni anlatır.' },
      { from: s('detail'), to: s('save') + 0.3, html: 'Tat notlarını<br><em>seç.</em>' },
      { from: s('save') + 0.3, to: s('card') + 0.2, html: 'Zevkin değişince<br><em>tipin de</em> değişir.' },
      { from: s('card') + 0.2, to: null, html: 'Seninki<br><em>hangisi?</em>' },
    ],
    zooms: [{ at: s('save') + 1.0, dur: 0.6, z: 1.08, x: 0.5, y: 0.3, until: s('evo') - 0.2 }],
  },
  rescue: {
    heads: [
      { from: 0, to: s('save') - 0.6, html: 'Dün kahveni<br><em>kaydetmeyi</em> unuttun mu?' },
      { from: s('save') - 0.6, to: s('badge') - 1.6, html: 'Dünü ekle,<br><em>serin</em> devam etsin.' },
      { from: s('badge') - 1.6, to: null, html: '<em>30 gün.</em><br>Seri kurtarıldı.' },
    ],
    zooms: [{ at: s('save') + 1.0, dur: 0.6, z: 1.08, x: 0.5, y: 0.3, until: s('badge') - 0.3 }],
  },
};

(async () => {
  const cfg = { ...CONFIGS[name], endAt: rec };
  const total = Math.round((rec + END) * FPS);
  const out = `${S}/out/${name}`; fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(out)) fs.unlinkSync(`${out}/${f}`);
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto('http://localhost:8081/stage.html');
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate((c) => window.setup(c), cfg);
  const list = only === 'preview' ? (process.argv[4] || '').split(',').map(Number) : [...Array(total).keys()];
  for (const i of list) {
    const t = i / FPS;
    const fr = Math.min(marks.end, i + 1);
    await page.evaluate(([t, src]) => window.draw(t, src), [t, `rec/${name}/f${String(fr).padStart(5, '0')}.jpg`]);
    await page.screenshot({ path: `${out}/o${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 95 });
  }
  await b.close();
  if (only === 'preview') return;
  fs.mkdirSync(`${S}/videos`, { recursive: true });
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', `${out}/o%05d.jpg`,
    '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-shortest',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', '128k', `${S}/videos/${name}.mp4`]);
  console.log(name, (total / FPS).toFixed(1), 'sn');
})();
