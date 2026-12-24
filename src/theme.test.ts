import { describe, expect, it, vi } from 'vitest';

// Telefon görünümü: test içinde değiştirilir
let system: 'light' | 'dark' = 'light';
vi.mock('react-native', () => ({ Platform: { OS: 'web' }, Appearance: { setColorScheme: () => {}, getColorScheme: () => system, addChangeListener: () => ({ remove() {} }) } }));
vi.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
const store = new Map<string, string>();
globalThis.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } as unknown as Storage;

const theme = await import('./theme');

describe('canlı tema değişimi', () => {
  it('telefonu izlerken görünüm değişince renkler ve themed stiller yenilenir', () => {
    const styles = theme.themed(() => ({ box: { backgroundColor: theme.colors.bg }, dark: theme.isDark }));
    const lightBg = theme.colors.bg;
    expect(styles.box.backgroundColor).toBe(lightBg);

    system = 'dark';
    theme.syncSystemScheme();
    expect(theme.isDark).toBe(true);
    expect(theme.colors.bg).not.toBe(lightBg);
    expect(styles.box.backgroundColor).toBe(theme.colors.bg); // aynı nesne, yeni renk
    expect(styles.dark).toBe(true);
    expect(theme.type.body.color).toBe(theme.colors.text);
    expect(theme.tint.espresso).toBe('#D98B2B');
  });

  it('Ayarlardaki seçim telefonun görünümünü ezer ve kaydedilir', async () => {
    system = 'dark';
    await theme.setThemePref('light');
    expect(theme.isDark).toBe(false);
    expect(theme.themePref).toBe('light');
    expect(store.get('cupped.theme')).toBe('light');
    theme.syncSystemScheme(); // sabit tercihte telefon değişikliği yok sayılır
    expect(theme.isDark).toBe(false);
    await theme.setThemePref('system');
    expect(theme.isDark).toBe(true);
  });
});
