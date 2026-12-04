/**
 * Supabase istemcisi (hesap, eşitleme, fotoğraf deposu). Oturum telefonda saklanır ("cupped.auth"; "Verilerimi sil"
 * tüm cupped.* anahtarlarını sildiği için oturum da kapanır).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { ACCOUNT } from '../config/brand';

export const supabase = createClient(ACCOUNT.supabaseUrl, ACCOUNT.supabaseKey, {
  auth: {
    storage: AsyncStorage,
    storageKey: 'cupped.auth',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Oturum anahtarı yalnızca uygulama öndeyken yenilenir (arka planda pil harcamasın)
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => {
    if (s === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
