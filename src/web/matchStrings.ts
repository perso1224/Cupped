import { EN_PALATE_TYPES } from '../i18n/enData';
import { en } from '../i18n/en';
import { tr, type Strings } from '../i18n/tr';
import { PALATE_TYPES } from '../config/scoring.config';

/**
 * Web uyum ve "Kahve kişiliğin ne?" sayfalarının metinleri. Uygulamada zaten olanlar oradan alınır (iki kopya olmasın); yalnız sayfaya özgü
 * olanlar burada. scripts/buildMatchPage.mjs bunları üretim anında (Türkçe ortamda) okuyup docs/uyum.js'e gömer.
 */
const PAGE = {
  tr: {
    title: 'Kahve damağınız uyuşuyor mu?',
    invite: (type: string) => `Arkadaşının damak tipi: ${type}. Üç soruya cevap ver, uyumunuzu gör.`,
    step: 'Soru',
    back: 'Geri',
    see: 'Uyumu gör',
    seeNoNotes: 'Bilmiyorum, uyumu gör',
    notesHint: 'En fazla 2 tat seçebilirsin.',
    haveApp: 'Cupped yüklüyse',
    open: "Cupped'ta aç",
    you: 'Sen',
    friend: 'Arkadaşın',
    guess: 'Bu bir ilk tahmin: senin tarafın yalnız üç cevaba dayanıyor.',
    sendTitle: 'Sonucu arkadaşına gönder',
    sendBody: 'Bağlantıda damak kodun var; arkadaşın açıp "Cupped\'ta aç"a dokununca uyumunuzu kendi telefonunda görür.',
    send: 'Gönder',
    copy: 'Bağlantıyı kopyala',
    copied: 'Kopyalandı',
    copyFail: 'Kopyalanamadı. Bağlantıyı elle seç:',
    code: 'Damak kodun',
    message: (pct: string, link: string) => `Kahve uyumumuz ${pct}! Benim damak kodum burada: ${link}`,
    appTitle: 'Gerçek damak tipini bul',
    appBody: 'Cupped ücretsiz bir kahve günlüğü. Fincanlarını kaydettikçe tahminin yerini gerçek damak tipin alır.',
    soon: "Yakında App Store ve Google Play'de",
    after: "Kurunca bu sayfaya dön ve \"Cupped'ta aç\"a dokun; uyumunuz orada çıkar.",
    again: 'Yeniden cevapla',
    badTitle: 'Bu bağlantı okunamadı',
    badBody: 'Damak kodu eksik ya da hatalı. Arkadaşından bağlantıyı yeniden göndermesini iste.',
    quizTitle: 'Kahve kişiliğin ne?',
    quizLead: 'Üç soruya cevap ver, damak tipini gör.',
    quizSee: 'Sonucu gör',
    quizSeeNoNotes: 'Bilmiyorum, sonucu gör',
    quizKicker: 'Kahve kişiliğin',
    quizGuess: 'Bu bir ilk tahmin: yalnız üç cevabına dayanıyor.',
    quizSendTitle: 'Arkadaşınla uyuşuyor musunuz?',
    quizSendBody: 'Bağlantıyı gönder. Arkadaşın üç soruya cevap verince uyumunuzu görür. Bağlantıda damak kodun var.',
    quizMessage: (type: string, link: string) => `Kahve kişiliğim: ${type}. Uyuşuyor muyuz, bak: ${link}`,
    imageKicker: 'Kahve kişiliğim',
    imageCode: 'Damak kodum',
    shareImage: 'Görseli paylaş',
    saveImage: 'Görseli indir',
  },
  en: {
    title: 'Do your coffee tastes match?',
    invite: (type: string) => `Your friend's palate type: ${type}. Answer three questions to see your match.`,
    step: 'Question',
    back: 'Back',
    see: 'See our match',
    seeNoNotes: 'Not sure, see our match',
    notesHint: 'You can pick up to 2 flavors.',
    haveApp: 'Already have Cupped?',
    open: 'Open in Cupped',
    you: 'You',
    friend: 'Your friend',
    guess: 'This is a first guess: your side is based on just three answers.',
    sendTitle: 'Send it to your friend',
    sendBody: 'The link holds your palate code; when your friend opens it and taps "Open in Cupped", they see the match on their own phone.',
    send: 'Send',
    copy: 'Copy link',
    copied: 'Copied',
    copyFail: "Couldn't copy. Select the link yourself:",
    code: 'Your palate code',
    message: (pct: string, link: string) => `Our coffee match is ${pct}! Here is my palate code: ${link}`,
    appTitle: 'Find your real palate type',
    appBody: 'Cupped is a free coffee diary. As you log cups, your real palate type replaces the guess.',
    soon: 'Coming soon to the App Store and Google Play',
    after: 'Once installed, come back to this page and tap "Open in Cupped" to see your match there.',
    again: 'Answer again',
    badTitle: "This link couldn't be read",
    badBody: 'The palate code is missing or wrong. Ask your friend to send the link again.',
    quizTitle: "What's your coffee personality?",
    quizLead: 'Answer three questions to see your palate type.',
    quizSee: 'See my result',
    quizSeeNoNotes: 'Not sure, see my result',
    quizKicker: 'Your coffee personality',
    quizGuess: 'This is a first guess: it is based on just three answers.',
    quizSendTitle: 'Do you and a friend match?',
    quizSendBody: 'Send the link. Once your friend answers three questions, they see your match. The link holds your palate code.',
    quizMessage: (type: string, link: string) => `My coffee personality: ${type}. Do we match? ${link}`,
    imageKicker: 'My coffee personality',
    imageCode: 'My palate code',
    shareImage: 'Share image',
    saveImage: 'Download image',
  },
};

/** Yüzdeye göre değişen cümle, [en az yüzde, cümle] basamaklarına çevrilir (eşikler uygulamadan okunur). */
function verdictSteps(verdict: (p: number) => string): [number, string][] {
  const out: [number, string][] = [];
  for (let p = 0; p <= 100; p++) if (!out.length || out[out.length - 1][1] !== verdict(p)) out.push([p, verdict(p)]);
  return out;
}

function build(s: Strings, page: (typeof PAGE)['tr'], types: Record<string, { name: string; tagline: string }>) {
  const { common, clash, idea, commonNone, clashNone, clashUnclear, clashes, ideas, sameType, kicker } = s.match;
  const { placeQ, methodQ, notesQ, place } = s.onboarding;
  return {
    ...page,
    invite: page.invite('{type}'),
    message: page.message('{pct}', '{link}'),
    quizMessage: page.quizMessage('{type}', '{link}'),
    match: { common, clash, idea, commonNone, clashNone, clashUnclear, clashes, ideas, sameType, kicker },
    verdict: verdictSteps(s.match.verdict),
    placeQ,
    methodQ,
    notesQ,
    place,
    methods: s.methods,
    notes: s.notes,
    types,
  };
}

const typesTr = Object.fromEntries(PALATE_TYPES.map((t) => [t.id, { name: t.name, tagline: t.tagline }]));

/** Yalnız Türkçe ortamda (test / üretim betiği) doğru: `tr` ve PALATE_TYPES orada Türkçedir. */
export const MATCH_PAGE_STRINGS = { tr: build(tr, PAGE.tr, typesTr), en: build(en, PAGE.en, EN_PALATE_TYPES) };
export type MatchPageStrings = (typeof MATCH_PAGE_STRINGS)['tr'];
