import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Ekranın "şimdi"si (ms): ekran öne gelince, uygulama arka plandan dönünce ve gece yarısı yenilenir.
 * Bugüne bağlı hesaplar bunu kullanmalı: React Compiler bileşendeki `new Date()` sonucunu saklar, bu yüzden
 * ekran yeniden çizilse bile uygulamanın ilk açıldığı gün görünmeye devam ederdi.
 */
export function useNow(): number {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useFocusEffect(useCallback(() => setNowMs(Date.now()), []));
  // Ekran açık kalırken gece yarısı geçerse (şarjda açık bırakılan telefon)
  useEffect(() => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5).getTime();
    const t = setTimeout(() => setNowMs(Date.now()), midnight - now.getTime());
    return () => clearTimeout(t);
  }, [nowMs]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setNowMs(Date.now());
    });
    return () => sub.remove();
  }, []);
  return nowMs;
}
