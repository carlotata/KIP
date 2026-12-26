import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, type ViewStyle } from 'react-native';
import {
  getFloatingShadow,
  KIP_LIGHT_COLORS,
  type KipColorPalette,
} from './tokens';

export interface ThemeContextValue {
  colors: KipColorPalette;
  isDark: boolean;
  reduceMotion: boolean;
  floatingShadow: ViewStyle;
}

/**
 * KIP always runs in Daylight Trail-Map Mode (matching apps/web/styles.css :root).
 * No dark/light toggle — warm paper (#EEF1EA) + tactile DMG cartridge shell (#E0E3D8).
 */
const DEFAULT_THEME: ThemeContextValue = {
  colors: KIP_LIGHT_COLORS,
  isDark: false,
  reduceMotion: false,
  floatingShadow: getFloatingShadow(false),
};

const ThemeContext = createContext<ThemeContextValue>(DEFAULT_THEME);

export function KipThemeProvider({ children }: { children: React.ReactNode }) {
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

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors: KIP_LIGHT_COLORS,
      isDark: false,
      reduceMotion,
      floatingShadow: getFloatingShadow(false),
    }),
    [reduceMotion],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useKipTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
