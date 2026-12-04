import { Fragment, type ComponentType, type ReactNode } from 'react';
import { useThemeKey } from '../theme';

/**
 * Tema (açık/koyu) değişince içindekileri yeni renklerle yeniden çizer (yeniden yükleme olmadan).
 * Gezinme durumu korunur; yalnızca ekranın içi yeniden kurulur.
 */
export function ThemeScope({ children }: { children: ReactNode }) {
  const key = useThemeKey();
  return <Fragment key={key}>{children}</Fragment>;
}

/** Gezgin `screenLayout` için: her ekran ThemeScope içinde. */
export const themeScreenLayout = ({ children }: { children: ReactNode }) => <ThemeScope>{children}</ThemeScope>;

/** Gezgini screenLayout almayan ekranlar (iOS NativeTabs sekmeleri) için. */
export function withThemeScope<P extends object>(Screen: ComponentType<P>) {
  function Scoped(props: P) {
    return (
      <ThemeScope>
        <Screen {...props} />
      </ThemeScope>
    );
  }
  Scoped.displayName = `ThemeScope(${Screen.displayName ?? Screen.name})`;
  return Scoped;
}
