const { open, S } = require('./flow');
const U = 'http://localhost:8081';
(async () => {
  const { b, page } = await open('full', { dsf: 2, nick: 'Ece', ctx: { viewport: { width: 390, height: 789 } } });
  await page.goto(U + '/'); await page.waitForTimeout(2000);
  await page.goto(U + '/wrapped?period=week'); await page.waitForTimeout(3000);
  for (let i = 1; i <= 7; i++) { await page.screenshot({ path: `${S}/promo/public/scr/raw-week${i}.png` }); await page.mouse.click(340, 400); await page.waitForTimeout(2500); }
  await b.close();
})();
