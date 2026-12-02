const { open, S } = require('./flow');
const U = 'http://localhost:8081';
(async () => {
  let { b, page } = await open('foam', { dsf: 2, nick: 'Mert', keep: 34 });
  await page.goto(U + '/match'); await page.waitForTimeout(3000);
  const code = (await page.locator('body').innerText()).match(/\b[0-9A-Z]{3}-[0-9A-Z]{3}\b/)[0];
  console.log('code', code); await b.close();
  ({ b, page } = await open('full', { dsf: 2, nick: 'Ece' }));
  await page.goto(U + '/'); await page.waitForTimeout(2000);
  await page.goto(U + '/match'); await page.waitForTimeout(2500);
  await page.locator('input >> visible=true').first().fill(code);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${S}/promo/public/scr/match2.png` });
  await page.mouse.wheel(0, 900); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${S}/promo/public/scr/match3.png` });
  await b.close();
  ({ b, page } = await open('full', { dsf: 2, nick: 'Ece' }));
  await page.goto(U + '/'); await page.waitForTimeout(2000);
  await page.goto(U + '/wrapped?period=week'); await page.waitForTimeout(3000);
  for (let i = 1; i <= 7; i++) { await page.screenshot({ path: `${S}/promo/public/scr/week${i}.png` }); await page.mouse.click(340, 420); await page.waitForTimeout(2500); }
  await b.close();
})();
