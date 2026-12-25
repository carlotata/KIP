import React, { createContext, useContext } from 'react';
import { useColorScheme } from 'react-native';
import { useKipStore } from '../store/useKipStore';
import {
  KIP_DARK_COLORS,
  KIP_LIGHT_COLORS,
  type KipColorPalette,
} from './tokens';

interface ThemeContextValue {
  colors: KipColorPalette;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextValue>({
  colors: KIP_DARK_COLORS,
  isDark: true,
});

export function KipThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const themeSetting = useKipStore((s) => s.settings.theme);

  const isDark =
    themeSetting === 'dark' ||
    (themeSetting === 'system' && systemScheme !== 'light');

  return (
    <ThemeContext.Provider
      value={{
        colors: isDark ? KIP_DARK_COLORS : KIP_LIGHT_COLORS,
        isDark,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useKipTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
