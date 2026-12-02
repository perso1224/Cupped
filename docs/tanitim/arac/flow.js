// Ortak kurulum: örnek veriyle telefon boyutunda sayfa açar.
const { chromium } = require('playwright');
const fs = require('fs');
const S = process.env.S;

async function open(seed, opts = {}) {
  const b = await chromium.launch(opts.launch || {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: opts.dsf || 1, locale: 'tr-TR', isMobile: true, hasTouch: true, ...(opts.ctx || {}) });
  const entries = fs.readFileSync(`${S}/seed/${seed}.json`, 'utf8');
  const profile = JSON.stringify({ cupsPerDay: 'few', usualPlace: 'mixed', favMethod: 'filter', notes: ['fruity', 'floral'], goal: 'explore', nickname: 'Deniz', onboardedAt: new Date(Date.now() - 40 * 864e5).toISOString(), starterTypeId: 'third_wave_nomad' });
  const metrics = JSON.stringify({ widgetPromoDone: true, reminderEnabled: false, lastBackupAt: new Date().toISOString(), celebratedBadges: opts.celebrated || [], lastEvolutionAt: 'lastEvolutionAt' in opts ? opts.lastEvolutionAt : new Date().toISOString(), activeDays: [] });
  await ctx.addInitScript(([e, p, m]) => {
    if (!localStorage.getItem('seeded')) {
      localStorage.setItem('cupped.entries.v1', e); localStorage.setItem('cupped.profile.v1', p); localStorage.setItem('cupped.metrics.v1', m); localStorage.setItem('seeded', '1');
    }
  }, [entries, profile, metrics]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('ERR', e.message));
  return { b, ctx, page };
}
module.exports = { open, S };
