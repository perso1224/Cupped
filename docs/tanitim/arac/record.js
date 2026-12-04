// Uygulamanın web sürümünü telefon boyutunda (390x844, 2x) kare kare kaydeder.
// Uygulamanın saati sahte saatle 1/30 sn ilerletilir, her adımda ekran görüntüsü alınır (akıcı ve net).
// Çıktı: rec/<senaryo>/f00001.jpg ... + marks.json {ad: kare no}
const { open, S } = require('./flow');
const fs = require('fs');

const name = process.argv[2];
const URL = 'http://localhost:8081';
const FPS = 30;
const DT = 1000 / FPS;

async function main() {
  const seed = { hero: 'full', fast: 'full', palate: 'evolve', rescue: 'rescue' }[name];
  const { b, ctx, page } = await open(seed, { dsf: 2, lastEvolutionAt: null });
  // Dokunma halkası: sahte saatle oynayan rAF ile çizilir (kayıt hızıyla uyumlu)
  if (!process.env.NORIPPLE) await ctx.addInitScript(() => {
    const add = () => {
      document.addEventListener('pointerdown', (e) => {
        const d = document.createElement('div');
        Object.assign(d.style, { position: 'fixed', left: e.clientX + 'px', top: e.clientY + 'px', width: '54px', height: '54px', margin: '-27px 0 0 -27px',
          borderRadius: '50%', pointerEvents: 'none', zIndex: 2147483647, background: 'rgba(217,139,43,.25)', border: '3px solid rgba(217,139,43,.95)',
          boxShadow: '0 0 0 1.5px rgba(255,255,255,.7)' });
        document.body.appendChild(d);
        const t0 = performance.now();
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / 520);
          const s = k < 0.5 ? 0.55 + 0.45 * (1 - Math.pow(1 - k / 0.5, 3)) : 1 + 0.2 * (k - 0.5) / 0.5;
          d.style.transform = `scale(${s})`;
          d.style.opacity = String(k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55);
          if (k < 1) requestAnimationFrame(step); else d.remove();
        };
        requestAnimationFrame(step);
      }, true);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
  });

  await page.clock.install();
  await page.goto(URL + '/');
  for (let i = 0; i < 120; i++) await page.clock.runFor(DT); // açılış animasyonu kayda girmesin
  await page.mouse.move(380, 830);
  if (name === 'hero') {
    await page.goto(URL + '/new');
    for (let i = 0; i < 60; i++) await page.clock.runFor(DT);
    await page.locator('text="Fotoğrafsız devam et" >> visible=true').first().click();
    for (let i = 0; i < 40; i++) await page.clock.runFor(DT);
  }

  const dir = `${S}/rec/${name}`; fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(`${dir}/${f}`);
  let n = 0;
  const marks = {}; const taps = [];
  const frame = async () => {
    await page.clock.runFor(DT);
    await page.screenshot({ path: `${dir}/f${String(++n).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 94 });
  };
  const wait = async (ms) => { for (let i = 0; i < Math.round(ms / DT); i++) await frame(); };
  const mark = (k) => { marks[k] = n; };
  const v = (t) => page.locator(`text="${t}" >> visible=true`).first();
  // Parmakla dokunma: bas, kısa süre tut (basılma efekti görünsün), bırak
  const tap = async (loc, after = 450) => {
    const bx = await loc.boundingBox({ timeout: 5000 });
    await page.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2);
    taps.push({ f: n + 1, x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 });
    await page.mouse.down(); await wait(100); await page.mouse.up();
    await wait(after);
  };
  // Parmakla kaydırma gibi yumuşak kaydırma (öğe alttaki düğmenin arkasında kalmasın)
  const scrollTo = async (loc, targetY = 520) => {
    const bx = await loc.boundingBox({ timeout: 5000 });
    let dy = bx.y - targetY; const steps = 12;
    await page.mouse.move(195, 500);
    for (let i = 0; i < steps; i++) { const k = (1 - Math.cos(Math.PI * (i + 1) / steps)) / 2 - (1 - Math.cos(Math.PI * i / steps)) / 2; await page.mouse.wheel(0, dy * k); await frame(); }
    await wait(150);
  };
  const plus = () => page.getByRole('button', { name: 'Fincan ekle', exact: true }).last();

  if (name === 'hero') {
    await wait(600);
    mark('start');
    await tap(v('Türk kahvesi'), 380);
    await tap(v('Kuzgun Kahve'), 420);
    mark('stop');
    await tap(v('Skoru gör'), 3200);
  } else if (name === 'fast') {
    await wait(1500);
    mark('start');
    await tap(plus(), 600);
    await tap(v('Fotoğrafsız devam et'), 500);
    await tap(v('Espresso'), 380);
    await tap(v('Kuzgun Kahve'), 420);
    mark('stop');
    await tap(v('Skoru gör'), 4300);
  } else if (name === 'palate') {
    await wait(1300);
    await tap(plus(), 600);
    await tap(v('Fotoğrafsız devam et'), 500);
    await tap(v('Mavi Kapı'), 450);
    mark('detail');
    await scrollTo(v('Detay ekle (isteğe bağlı)'), 560);
    await tap(v('Detay ekle (isteğe bağlı)'), 900);
    await tap(v('Meyvemsi'), 380);
    await tap(v('Çiçeksi'), 650);
    mark('save');
    await tap(v('Skoru gör'), 2700);
    mark('evo');
    await tap(v('Evrim kartını gör'), 300);
    mark('card');
    await wait(3800);
  } else if (name === 'rescue') {
    await wait(2200);
    await tap(v('Dünkü fincanı ekle'), 650);
    await tap(v('Fotoğrafsız devam et'), 500);
    await tap(v('Lale Roastery'), 500);
    mark('save');
    await tap(v('Skoru gör'), 3300);
    mark('badge');
    await tap(v('Tamam'), 400);
    mark('home');
    await wait(2800);
  }
  marks.end = n;
  fs.writeFileSync(`${dir}/marks.json`, JSON.stringify({ ...marks, taps }));
  console.log(name, 'kare', n, (n / FPS).toFixed(1) + ' sn', JSON.stringify(marks));
  await b.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
