// @ts-expect-error node türleri projede yok (test yalnız Node'da çalışır)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { tr } from '../i18n/tr';
import { extractCode } from '../lib/match';
import { MATCH_PAGE_STRINGS } from './matchStrings';

// WhatsApp, Instagram, iMessage önizlemesi: sayfa başındaki etiketler ve resimler
const BASE = 'https://perso1224.github.io/Cupped/';
const PAGES = [
  { file: 'index.html', locale: 'tr_TR', match: false },
  { file: 'en/index.html', locale: 'en_US', match: false },
  { file: 'uyum.html', locale: 'tr_TR', match: true },
  { file: 'en/match.html', locale: 'en_US', match: true },
  { file: 'test.html', locale: 'tr_TR', match: false },
  { file: 'en/quiz.html', locale: 'en_US', match: false },
];

describe('bağlantı önizlemesi', () => {
  it.each(PAGES)('$file', ({ file, locale, match }) => {
    const html: string = readFileSync(`docs/${file}`, 'utf8');
    const head = html.slice(0, html.indexOf('</head>'));
    const og = (key: string) => head.match(new RegExp(`<meta property="${key}" content="([^"]+)">`))?.[1];
    expect(og('og:title')).toBe(head.match(/<title>(.+)<\/title>/)?.[1]);
    expect(og('og:description')).toBe(head.match(/<meta name="description" content="([^"]+)">/)?.[1]);
    expect(og('og:locale')).toBe(locale);
    expect(head).toContain('<meta name="twitter:card" content="summary_large_image">');

    const image = og('og:image') ?? '';
    expect(image.startsWith(BASE)).toBe(true);
    const png = readFileSync(`docs/${image.slice(BASE.length)}`);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect([og('og:image:width'), og('og:image:height')]).toEqual(['1200', '630']);
    expect(png.length).toBeLessThan(150 * 1024);

    // Uyum sayfası: sabit adres verilirse paylaşan uygulama # sonrasındaki kodu düşürebilir; kod da başlıkta olmamalı
    if (match) {
      expect(og('og:url')).toBeUndefined();
      expect(head).not.toMatch(/rel="canonical"/);
    }
    for (const m of head.matchAll(/content="([^"]*)"/g)) expect(extractCode(m[1])).toBeNull();
  });
});

describe('gizlilik metni', () => {
  it.each([
    ['gizlilik.html', MATCH_PAGE_STRINGS.tr.quizTitle, 'kahvenin rengi de telefonda okunur', tr.privacy.items],
    ['en/privacy.html', MATCH_PAGE_STRINGS.en.quizTitle, 'the color of the coffee is also read on your phone', en.privacy.items],
  ] as const)('%s: test sayfası ve renk okuma anlatılır, uygulamadaki metinle aynı', (file, quiz, color, items) => {
    const html: string = readFileSync(`docs/${file}`, 'utf8').replace(/’/g, "'");
    expect(html).toContain(quiz);
    expect(html).toContain(color);
    expect(items.some(([, body]) => body.includes(color))).toBe(true);
  });
});
