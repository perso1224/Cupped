import { compatibility, decodeCode, encodeProfile, METHODS_ORDER, NOTES_ORDER, type TasteProfile } from '../lib/match';
import { starterTasteProfile, type UsualPlace } from '../lib/onboarding';
import type { Method, TasteNote } from '../lib/types';
import type { MatchPageStrings } from './matchStrings';

/**
 * Tarayıcıda Damak Uyumu (docs/uyum.html, docs/en/match.html) ve arkadaş kodu istemeyen "Kahve kişiliğin ne?"
 * (docs/test.html, docs/en/quiz.html; #app'teki data-match uyum sayfasının adresidir). Hesap uygulamanın kendi kodudur; bu dosya
 * `node scripts/buildMatchPage.mjs` ile docs/uyum.js'e derlenir. Bu dosyayı, match.ts'i, palate.ts'i ya da kullanılan
 * metinleri değiştirince betiği yeniden çalıştır (matchPage.test.ts unutulursa kırılır).
 * Ağ isteği, çerez, depolama ve ölçüm yok. Koddan gelen hiçbir şey HTML olarak yazılmaz.
 */

/** Mağaza bağlantıları: yayından sonra doldurulur. İkisi de boşken sayfa "yakında" der. */
const STORES = { ios: '', android: '' };

declare const __STRINGS__: Record<'tr' | 'en', MatchPageStrings>;

/** '#' sonrasını okur: tam olarak bir damak kodu değilse null. */
function codeFromHash(hash: string): string | null {
  const m = /^#([0-9A-Za-z]{3})-?([0-9A-Za-z]{3})$/.exec(hash);
  if (!m) return null;
  const friend = decodeCode(m[1] + m[2]);
  return friend && encodeProfile(friend);
}

/** Testler derlenmiş sayfayı uygulamanın koduyla karşılaştırır. */
Object.assign(globalThis, { CuppedMatch: { codeFromHash, decodeCode, encodeProfile, compatibility, starterTasteProfile, STORES, strings: __STRINGS__ } });

type Child = Node | string;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...children); // metinler metin düğümü olur, HTML olarak yorumlanmaz
  return n;
}
function button(label: string, cls: string, onClick: () => void) {
  const b = el('button', { type: 'button', class: cls }, label);
  b.addEventListener('click', onClick);
  return b;
}

/** Paylaşılacak kare görsel (1080 × 1080), tarayıcıda çizilir. Tuval yoksa null: düğme görünmez. */
function resultImage(t: MatchPageStrings, type: { name: string; tagline: string }, code: string): Promise<File | null> {
  const size = 1080;
  const pad = 96;
  const canvas = el('canvas', { width: String(size), height: String(size) });
  const c = canvas.getContext('2d');
  if (!c) return Promise.resolve(null);
  const serif = 'Georgia, "Times New Roman", serif';
  const sans = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const write = (text: string, y: number, font: string, color: string, lineHeight = 0) => {
    c.font = font;
    c.fillStyle = color;
    let line = '';
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && c.measureText(next).width > size - pad * 2) {
        c.fillText(line, pad, y);
        y += lineHeight;
        line = word;
      } else line = next;
    }
    c.fillText(line, pad, y);
    return y;
  };
  c.fillStyle = '#17110D';
  c.fillRect(0, 0, size, size);
  c.fillStyle = '#D98B2B';
  c.fillRect(0, 0, size, 20);
  write(t.imageKicker, 250, `700 44px ${sans}`, '#E0A15A');
  const y = write(type.name, 390, `700 116px ${serif}`, '#F4EDE6', 126);
  write(type.tagline, y + 100, `44px ${sans}`, '#D9CFC6', 62);
  write('Cupped', 984, `700 56px ${serif}`, '#F4EDE6');
  c.textAlign = 'right';
  c.font = `36px ${sans}`;
  c.fillStyle = '#B3A89F';
  c.fillText(`${t.imageCode}: ${code}`, size - pad, 984);
  return new Promise((done) => canvas.toBlob((b) => done(b && new File([b], 'cupped.png', { type: 'image/png' })), 'image/png'));
}

function start(root: HTMLElement) {
  const lang = document.documentElement.lang === 'en' ? 'en' : 'tr';
  const t = __STRINGS__[lang];
  const pctText = (n: number) => (lang === 'tr' ? `%${n}` : `${n}%`);

  /** Doluysa bu, kişilik testi sayfasıdır; gönderilen bağlantı bu uyum sayfasını açar. */
  const matchPage = root.dataset.match;

  let code: string | null = null;
  let friend: TasteProfile | null = null;
  let place: UsualPlace | null = null;
  let method: Method | null = null;
  let notes: TasteNote[] = [];

  /** Ekranı değiştirir; klavye ve ekran okuyucu yeni başlıktan sürer. */
  function show(first: boolean, ...nodes: Node[]) {
    root.replaceChildren(...nodes);
    if (first) return;
    window.scrollTo(0, 0);
    root.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true });
  }
  const openInApp = (cls: string) => el('a', { class: cls, href: `cupped://match?code=${code}` }, t.open);

  function load(first: boolean) {
    if (matchPage) {
      place = method = null;
      notes = [];
      return question(0, first);
    }
    code = codeFromHash(window.location.hash);
    friend = code ? decodeCode(code) : null;
    place = method = null;
    notes = [];
    const other = document.getElementById('lang') as HTMLAnchorElement | null;
    if (other) other.hash = code ?? '';
    if (friend) question(0, first);
    else show(first, el('h1', { tabindex: '-1', 'data-focus': '' }, t.badTitle), el('p', { class: 'lead', role: 'alert' }, t.badBody));
  }

  function question(step: 0 | 1 | 2, first = false) {
    const head =
      step === 0
        ? [
            el('h1', {}, matchPage ? t.quizTitle : t.title),
            el('p', { class: 'lead' }, matchPage ? t.quizLead : t.invite.replace('{type}', t.types[friend!.typeId].name)),
          ]
        : [];
    const title = [t.placeQ, t.methodQ, t.notesQ][step];
    const box = el(
      'section',
      { 'aria-labelledby': 'q' },
      el('p', { class: 'step' }, `${t.step} ${step + 1}/3`),
      el('h2', { id: 'q', tabindex: '-1', 'data-focus': '' }, title),
    );
    if (step === 0) {
      for (const [k, label] of Object.entries(t.place)) box.append(button(label, 'option', () => ((place = k as UsualPlace), question(1))));
    } else if (step === 1) {
      for (const m of METHODS_ORDER) box.append(button(t.methods[m], 'option', () => ((method = m), question(2))));
    } else {
      const [see, seeNoNotes] = matchPage ? [t.quizSee, t.quizSeeNoNotes] : [t.see, t.seeNoNotes];
      const go = button(seeNoNotes, 'primary', result);
      const chips = NOTES_ORDER.map((n) => {
        const b = button(t.notes[n], 'chip', () => {
          if (notes.includes(n)) notes = notes.filter((x) => x !== n);
          else if (notes.length < 2) notes = [...notes, n];
          paint();
        });
        return { n, b };
      });
      const paint = () => {
        for (const { n, b } of chips) {
          b.setAttribute('aria-pressed', String(notes.includes(n)));
          b.setAttribute('aria-disabled', String(notes.length >= 2 && !notes.includes(n)));
        }
        go.textContent = notes.length ? see : seeNoNotes;
      };
      paint();
      box.append(el('p', { class: 'hint' }, t.notesHint), el('div', { class: 'chips' }, ...chips.map((c) => c.b)), go);
    }
    const foot =
      step === 0
        ? matchPage
          ? [] // kod yok, uygulamada açılacak bir şey de yok
          : [el('p', { class: 'open' }, t.haveApp, ' ', openInApp('outline'))]
        : [button(t.back, 'plain', () => question((step - 1) as 0 | 1))];
    show(first, ...head, box, ...foot);
  }

  /** Damak kodu, bağlantıyı gönder / kopyala; `image` verilirse görsel düğmesi de. */
  function sendSection(title: string, body: string, myCode: string, link: string, message: string, image?: Promise<File | null>) {
    const status = el('p', { class: 'hint', role: 'status' });
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(link);
        status.textContent = t.copied;
      } catch {
        status.replaceChildren(t.copyFail, ' ', el('span', { class: 'link' }, link));
      }
    };
    const send = async () => {
      try {
        await navigator.share({ text: message });
      } catch (e) {
        if ((e as Error)?.name !== 'AbortError') await copy(); // vazgeçmek hata değil
      }
    };
    const canShare = typeof navigator.share === 'function';
    const box = el(
      'section',
      {},
      el('h2', {}, title),
      el('p', {}, body),
      el('p', { class: 'code' }, `${t.code}: `, el('strong', {}, myCode)),
      ...(canShare ? [button(t.send, 'primary', send)] : []),
      button(t.copy, canShare ? 'outline wide' : 'primary', copy),
      status,
    );
    // Düğme görsel hazır olunca gelir: paylaşım menüsü dokunuşla aynı anda açılmalı (iOS beklemeye izin vermez)
    void image?.then((file) => file && status.before(imageButton(file, message)));
    return box;
  }

  function imageButton(file: File, text: string) {
    const save = () => {
      const url = URL.createObjectURL(file);
      el('a', { href: url, download: file.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    };
    if (!navigator.canShare?.({ files: [file] })) return button(t.saveImage, 'outline wide', save);
    return button(t.shareImage, 'outline wide', async () => {
      try {
        await navigator.share({ files: [file], text });
      } catch (e) {
        if ((e as Error)?.name !== 'AbortError') save();
      }
    });
  }

  function appSection(withOpen: boolean) {
    const stores = [
      ['App Store', STORES.ios],
      ['Google Play', STORES.android],
    ].filter(([, url]) => url);
    return el(
      'section',
      {},
      el('h2', {}, t.appTitle),
      el('p', {}, t.appBody),
      ...(stores.length
        ? [el('p', { class: 'stores' }, ...stores.map(([name, url]) => el('a', { class: 'outline', href: url }, name))), ...(withOpen ? [el('p', { class: 'hint' }, t.after)] : [])]
        : [el('p', { class: 'soon' }, t.soon)]),
      ...(withOpen ? [el('p', { class: 'open' }, t.haveApp, ' ', openInApp('outline'))] : []),
    );
  }

  /** Arkadaş kodu olmadan sonuç: damak tipi, kod ve uyum sayfasını açan bağlantı. */
  function quizResult(mine: TasteProfile) {
    const type = t.types[mine.typeId];
    const myCode = encodeProfile(mine);
    const link = new URL(`${matchPage}#${myCode}`, window.location.href).href;
    const message = t.quizMessage.replace('{type}', type.name).replace('{link}', link);
    show(
      false,
      el(
        'section',
        { class: 'result' },
        el('h1', { tabindex: '-1', 'data-focus': '' }, el('span', { class: 'step' }, t.quizKicker), ' ', type.name),
        el('p', {}, type.tagline),
        el('p', { class: 'hint' }, t.quizGuess),
      ),
      sendSection(t.quizSendTitle, t.quizSendBody, myCode, link, message, resultImage(t, type, myCode)),
      appSection(false),
      button(t.again, 'plain', () => load(false)),
    );
  }

  function result() {
    const mine = starterTasteProfile({ usualPlace: place!, favMethod: method!, notes });
    if (matchPage) return quizResult(mine);
    const m = compatibility(mine, friend!);
    const pct = pctText(m.pct);
    const x = t.match;
    const common =
      m.common?.kind === 'note' ? t.notes[m.common.note] : m.common?.kind === 'method' ? t.methods[m.common.method] : m.common ? x.sameType : x.commonNone;
    const clash = m.clash ? x.clashes[m.clash] : m.pct >= 60 ? x.clashNone : x.clashUnclear;
    const type = (who: string, id: string) => el('div', {}, el('dt', {}, who), el('dd', {}, t.types[id].name));
    const row = (k: string, v: string) => el('div', {}, el('dt', {}, k), el('dd', {}, v));

    const myCode = encodeProfile(mine);
    const link = `${window.location.origin}${window.location.pathname}#${myCode}`;
    const message = t.message.replace('{pct}', pct).replace('{link}', link);

    show(
      false,
      el(
        'section',
        { class: 'result' },
        el('h1', { tabindex: '-1', 'data-focus': '' }, el('span', { class: 'step' }, x.kicker), ' ', el('span', { class: 'pct' }, pct)),
        el('p', { class: 'verdict' }, [...t.verdict].reverse().find(([min]) => m.pct >= min)![1]),
        el('dl', { class: 'types' }, type(t.you, mine.typeId), type(t.friend, friend!.typeId)),
        el('p', { class: 'hint' }, t.types[mine.typeId].tagline),
        el('dl', {}, row(x.common, common), row(x.clash, clash), row(x.idea, x.ideas[m.idea])),
        el('p', { class: 'hint' }, t.guess),
      ),
      sendSection(t.sendTitle, t.sendBody, myCode, link, message),
      appSection(true),
      button(t.again, 'plain', () => load(false)),
    );
  }

  if (!matchPage) window.addEventListener('hashchange', () => load(false));
  load(true);
}

if (typeof document !== 'undefined') {
  const root = document.getElementById('app');
  if (root) start(root);
}
