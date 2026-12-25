import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, useColorScheme, type ViewStyle } from 'react-native';
import { useKipStore } from '../store/useKipStore';
import {
  getFloatingShadow,
  KIP_DARK_COLORS,
  KIP_LIGHT_COLORS,
  type KipColorPalette,
} from './tokens';

export interface ThemeContextValue {
  colors: KipColorPalette;
  isDark: boolean;
  reduceMotion: boolean;
  floatingShadow: ViewStyle;
}

const DEFAULT_THEME: ThemeContextValue = {
  colors: KIP_DARK_COLORS,
  isDark: true,
  reduceMotion: false,
  floatingShadow: getFloatingShadow(true),
};

const ThemeContext = createContext<ThemeContextValue>(DEFAULT_THEME);

export function KipThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const themeSetting = useKipStore((s) => s.settings.theme);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) {
          setReduceMotion(Boolean(enabled));
        }
      })
      .catch(() => {
        // Ignore on environments where AccessibilityInfo is unavailable
      });

    const subscription = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      (enabled) => {
        if (mounted) {
          setReduceMotion(Boolean(enabled));
        }
      },
    );

    return () => {
      mounted = false;
      subscription?.remove?.();
    };
  }, []);

  const isDark =
    themeSetting === 'dark' ||
    (themeSetting === 'system' && systemScheme !== 'light');

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors: isDark ? KIP_DARK_COLORS : KIP_LIGHT_COLORS,
      isDark,
      reduceMotion,
      floatingShadow: getFloatingShadow(isDark),
    }),
    [isDark, reduceMotion],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useKipTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
