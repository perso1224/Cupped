const { open, S } = require('./flow');
const U = 'http://localhost:8081';
const list = [['full','/','home'],['full','/passport','passport'],['full','/collection/badges','badges'],['full','/wall','wall'],['full','/match','match'],['full','/wrapped?period=week','week'],['full','/progress','progress'],['rescue','/','rescue'],['full','/profile','profile'],['full','/stats','stats']];
(async () => {
  for (const [seed, route, out] of list) {
    const { b, page } = await open(seed, { dsf: 2, nick: 'Ece' });
    await page.goto(U + '/'); await page.waitForTimeout(2500);
    if (route !== '/') { await page.goto(U + route); await page.waitForTimeout(3500); }
    await page.screenshot({ path: `${S}/promo/public/scr/${out}.png` });
    console.log(out, page.url());
    await b.close();
  }
})();
