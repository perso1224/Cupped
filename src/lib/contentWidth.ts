import { createContext, useContext, useState } from 'react';
import { Platform, useWindowDimensions, type LayoutChangeEvent } from 'react-native';

/**
 * iPad (ve geniş ekran) uyarlaması: uygulamanın içeriği en fazla bu genişlikte, ekranın ortasında durur.
 * Telefonlarda (≤ 640 pt) hiçbir şey değişmez. Kartlar, listeler ve paylaşım görselleri iPad'de
 * yayılıp bozulmasın diye tek kural.
 */
export const CONTENT_MAX = 640;

/**
 * Android tablette menü solda yüzen dikey kapsül olur. iPad'de ise Apple'ın kendi alt menüsü iPhone'daki gibi
 * altta durur (scripts/patchDeps.mjs: sekme çubuğu iPad'de "dar ekran" gibi çizilir), yan menü yok.
 */
export const WIDE_MIN = 700;
export const isWide = (windowWidth: number) => Platform.OS !== 'ios' && windowWidth >= WIDE_MIN;

/** Ekranın iki yanında bırakılacak boşluk (telefonda 0). */
export function sidePad(windowWidth: number): number {
  return Math.max(0, Math.round((windowWidth - CONTENT_MAX) / 2));
}

/** useWindowDimensions gibi, ama genişlik içerik alanının genişliği (iPad'de en fazla CONTENT_MAX). */
export function useContentSize(): { width: number; height: number } {
  const { width, height } = useWindowDimensions();
  // Tablette soldaki menü yer kaplar: içerik alanı ondan dar olabilir (iPad mini dikey)
  const avail = isWide(width) ? width - 2 * SIDE_BAR_SPACE : width;
  return { width: Math.min(avail, CONTENT_MAX), height };
}

/** Tablette sekme ekranlarında solda yüzen dikey menünün kapladığı yer (menü + kenar boşlukları). */
export const SIDE_BAR_SPACE = 104;

/** Sekme ekranları bu bağlamı açar: tablette içerik, soldaki yüzen menünün altında kalmasın. */
export const InTabsContext = createContext(false);

/**
 * Sayfanın kaydırma alanına eklenecek yan boşluk. Kaydırma alanı ekranın tamamını kaplar (her yerinden
 * kaydırılabilir), içerik ise bu boşlukla ortada durur. Telefonda 0.
 */
export function usePagePad(): number {
  const { width } = useWindowDimensions();
  const inTabs = useContext(InTabsContext);
  const pad = sidePad(width);
  return inTabs && isWide(width) ? Math.max(pad, SIDE_BAR_SPACE) : pad;
}

/** Yan yana iki sütun, sayfanın KENDİ genişliği bundan genişse (bölünmüş ekranda ve telefonda tek sütun). */
export const TWO_COLUMN_MIN = 700;
/** İki sütunlu sayfada içerik en fazla bu genişlikte, ortada. */
const TWO_COLUMN_MAX = 1040;

/** Büyük yazıda sütunlar da daha geniş olmalı: eşik yazı boyuyla birlikte büyür. */
export const fitsTwoColumns = (width: number, fontScale: number) => width >= TWO_COLUMN_MIN * Math.max(1, fontScale);

/** Liste + fincan düzeninde listenin genişliği (en dar hâli küçük telefon kadar). */
export const listPaneWidth = (width: number) => Math.max(320, Math.min(440, Math.round(width * 0.4)));

/**
 * İki sütun kararı. `onLayout` sayfanın en dıştaki kutusuna verilir; ilk ölçüye kadar pencere genişliği kullanılır.
 * pad: sayfanın yan boşluğu (tek sütunda usePagePad ile aynı).
 */
export function useTwoColumns(): { two: boolean; width: number; pad: number; onLayout: (e: LayoutChangeEvent) => void } {
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const [box, setBox] = useState(0);
  const onePad = usePagePad();
  const inTabs = useContext(InTabsContext);
  const width = box || windowWidth;
  const side = inTabs && isWide(windowWidth) ? SIDE_BAR_SPACE : 0; // Android tablette soldaki menü
  const two = fitsTwoColumns(width - 2 * side, fontScale);
  return {
    two,
    width,
    pad: two ? Math.max(side, Math.round((width - TWO_COLUMN_MAX) / 2)) : onePad,
    onLayout: (e) => setBox(e.nativeEvent.layout.width),
  };
}
