import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { Animated } from 'react-native';
import { SlideView, THEME_BY_KIND } from '../components/WrappedSlide';
import { periodWord } from '../i18n/tr';
import { buildWrapped } from '../lib/wrapped';
import type { CupEntry } from '../lib/types';

// Damak Özeti: gerçek fincanlardan üretilen her slayt türü hatasız çizilir.
const at = (d: number) => new Date(2026, 10, d, 9).toISOString();
const cup = (id: string, d: number, p: Partial<CupEntry> = {}): CupEntry => ({
  id,
  createdAt: at(d),
  photoUri: null,
  method: 'filter',
  placeName: 'Moda Kahve',
  venueKind: 'independent',
  notes: ['fruity'],
  origin: null,
  score: 60 + d,
  parts: { base: 40, effort: 20, depth: 0, discovery: 0, selectivity: 0 },
  palateTypeId: 'pourover_philosopher',
  ...p,
});

describe('Özet slaytları', () => {
  const entries = [
    cup('a', 3),
    cup('b', 4, { method: 'espresso', venueKind: 'home', placeName: null }),
    cup('c', 5, { placeName: 'Karaköy Kahve' }),
    cup('d', 6),
  ];
  const slides = [
    ...buildWrapped(entries, new Date(2026, 10, 1), new Date(2026, 11, 1)),
    // Yıl özetine özel slaytlar
    { kind: 'busyMonth' as const, monthStart: new Date(2026, 4, 1).toISOString(), cups: 12, streak: 5 },
    { kind: 'photos' as const, photos: ['cups/a.jpg', 'cups/b.jpg', 'cups/c.jpg', 'cups/d.jpg'] },
  ];

  it('birden çok slayt türü üretilir', () => {
    expect(new Set(slides.map((s) => s.kind)).size).toBeGreaterThan(5);
  });

  it.each(slides.map((s, i) => [s.kind, i] as const))('%s slaytı çizilir', async (_kind, i) => {
    const slide = slides[i];
    await render(
      <SlideView
        slide={slide}
        theme={THEME_BY_KIND[slide.kind]}
        W={360}
        H={640}
        enter={new Animated.Value(1)}
        periodLabel="Kasım 2026"
        kind="month"
        index={i}
        pw={periodWord('month', 0)}
        code="ABC123"
      />,
    );
    expect(screen.toJSON()).toBeTruthy();
  });
});
