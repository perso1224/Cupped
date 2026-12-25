// @ts-expect-error node türleri projede yok
import { execFileSync } from 'node:child_process';
// @ts-expect-error node türleri projede yok (test yalnız Node'da çalışır)
import { readFileSync } from 'node:fs';
// @ts-expect-error node türleri projede yok
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { PALATE_TYPES } from '../config/scoring.config';
import { matchLink } from '../config/brand';
import { compatibility, decodeCode, encodeProfile, extractCode, METHODS_ORDER, NOTES_ORDER, type TasteProfile } from '../lib/match';
import { starterTasteProfile, type UsualPlace } from '../lib/onboarding';
import { tr } from '../i18n/tr';
import { en } from '../i18n/en';
import { MATCH_PAGE_STRINGS } from './matchStrings';

// Yayındaki betik (docs/uyum.js) uygulamanın koduyla aynı sonucu vermeli. Kırılırsa: node scripts/buildMatchPage.mjs
type Web = {
  codeFromHash: (h: string) => string | null;
  decodeCode: typeof decodeCode;
  encodeProfile: typeof encodeProfile;
  compatibility: typeof compatibility;
  starterTasteProfile: typeof starterTasteProfile;
  strings: typeof MATCH_PAGE_STRINGS;
};
const ctx = vm.createContext({}) as { CuppedMatch: Web };
vm.runInContext(readFileSync('docs/uyum.js', 'utf8'), ctx);
const web = ctx.CuppedMatch;
const plain = <T,>(v: T): T => JSON.parse(JSON.stringify(v)); // vm nesneleri başka bağlamdan gelir

let seed = 7;
const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
function randomProfile(typeId: string): TasteProfile {
  const first = rnd(8);
  const second = rnd(8);
  const notes = [first, second].filter((i, k, a) => i < 7 && a.indexOf(i) === k).map((i) => NOTES_ORDER[i]);
  return { typeId, notes, methods: Object.fromEntries(METHODS_ORDER.map((m) => [m, rnd(4)])) as TasteProfile['methods'], home: rnd(4), cafe: rnd(4) };
}

describe('web uyum sayfası = uygulama', () => {
  it('bütün damak tipleri ve rastgele kodlarda aynı kod, aynı uyum', () => {
    for (const a of PALATE_TYPES)
      for (const b of PALATE_TYPES)
        for (let i = 0; i < 20; i++) {
          const pa = randomProfile(a.id);
          const pb = randomProfile(b.id);
          const code = encodeProfile(pa);
          expect(web.encodeProfile(pa)).toBe(code);
          expect(web.codeFromHash(`#${code}`)).toBe(code);
          expect(plain(web.decodeCode(code))).toEqual(decodeCode(code));
          expect(plain(web.compatibility(pa, pb))).toEqual(compatibility(pa, pb));
        }
  });
  it('anket cevaplarının hepsinde aynı ilk tahmin', () => {
    const notePicks = [[], ...NOTES_ORDER.map((n) => [n]), ...NOTES_ORDER.flatMap((n) => NOTES_ORDER.filter((x) => x !== n).map((x) => [n, x]))];
    for (const usualPlace of ['home', 'cafe', 'office', 'mixed'] as UsualPlace[])
      for (const favMethod of METHODS_ORDER)
        for (const notes of notePicks) {
          const p = starterTasteProfile({ usualPlace, favMethod, notes });
          expect(plain(web.starterTasteProfile({ usualPlace, favMethod, notes }))).toEqual(p);
          expect(decodeCode(encodeProfile(p))).toEqual(p);
        }
  });
  it('docs/uyum.js kaynakla aynı (sayfa kodu ve mağaza bağlantıları dahil)', () => {
    execFileSync('node', ['scripts/buildMatchPage.mjs', '--check'], { stdio: 'pipe' });
  }, 30000);
  it('metinler güncel', () => {
    expect(plain(web.strings)).toEqual(plain(MATCH_PAGE_STRINGS));
    expect(web.strings.en.types.classic_master.name).not.toBe(web.strings.tr.types.classic_master.name);
  });
  it('kod dışındaki her şey reddedilir', () => {
    const code = encodeProfile(randomProfile('night_shift'));
    for (const bad of ['', '#', code, `#${code}x`, `#x${code}`, `#${code}&a=1`, `# ${code}`, '#ABC-DEF', '#<img src=x onerror=alert(1)>', '#%3Cb%3E', `#${code}\n`])
      expect(web.codeFromHash(bad)).toBeNull();
    expect(web.codeFromHash(`#${code.toLowerCase().replace('-', '')}`)).toBe(code);
  });
});

describe('"Kahve kişiliğin ne?" sayfası', () => {
  const read = (p: string): string => readFileSync(`docs/${p}`, 'utf8');
  const style = (p: string) => /<style>[^]*<\/style>/.exec(read(p))![0];
  const csp = (p: string) => /<meta http-equiv[^>]*>/.exec(read(p))![0];
  it('uyum sayfasıyla aynı stil, aynı güvenlik kuralı, aynı betik; bağlantısı uyum sayfasını açar', () => {
    for (const [quiz, match, link, script] of [
      ['test.html', 'uyum.html', 'uyum.html', 'uyum.js'],
      ['en/quiz.html', 'en/match.html', 'match.html', '../uyum.js'],
    ]) {
      expect(style(quiz)).toBe(style(match));
      expect(csp(quiz)).toBe(csp(match));
      expect(read(quiz)).toContain(`<div id="app" data-match="${link}">`);
      expect(read(quiz)).toContain(`<script src="${script}">`);
      expect(read(match)).not.toContain('data-match');
    }
  });
});

describe('uyum bağlantısı', () => {
  it('QR, tek başına bağlantı ve mesajın tamamından aynı kod okunur; eski bağlantı da okunur', () => {
    for (const t of PALATE_TYPES)
      for (let i = 0; i < 200; i++) {
        const code = encodeProfile(randomProfile(t.id));
        const link = matchLink(code);
        const texts = [link, link.replace('uyum.html', 'en/match.html'), tr.match.shareMessage(code, link), en.match.shareMessage(code, link), `cupped://match?code=${code}`];
        for (const s of ['tr', 'en'] as const) texts.push(MATCH_PAGE_STRINGS[s].message.replace('{pct}', '72%').replace('{link}', link));
        for (const s of ['tr', 'en'] as const) texts.push(MATCH_PAGE_STRINGS[s].quizMessage.replace('{type}', MATCH_PAGE_STRINGS[s].types[t.id].name).replace('{link}', link));
        for (const s of texts) expect(extractCode(s)).toBe(code);
      }
  });
});
