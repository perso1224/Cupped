/**
 * İlk açılış sırası (ürün sahibi kararı, tek anahtar):
 * false: anket → giriş önerisi → ana sayfa.
 * true: anket → ana sayfa; giriş ilk fincan kaydedilince ana sayfada bir kez önerilir.
 * İki sırada da "zaten hesabım var" ilk sayfada durur.
 */
export const FIRST_CUP_FIRST: boolean = false;
