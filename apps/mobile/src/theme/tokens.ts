import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

export interface KipColorPalette {
  /** Material 3 Expressive Brand & Container Roles */
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;

  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;

  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;

  /** Material 3 Expressive 5-Step Tonal Surface Ladder */
  background: string;
  canvas: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surface: string;
  groupedSurface: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceElevated: string;
  elevatedSurface: string;
  surfaceContainerHighest: string;
  surfacePressed: string;
  segmentThumb: string;

  /** Outlines & Hairlines */
  outline: string;
  outlineVariant: string;
  separator: string;
  borderSubtle: string;
  border: string;

  /** Interactive Tint Aliases */
  tint: string;
  tintMuted: string;
  accent: string;
  accentMuted: string;

  /** Typography Hierarchy (WCAG AA/AAA) */
  text: string;
  textSecondary: string;
  textMuted: string;
  textTertiary: string;
  textInverse: string;

  /** Semantic Feedback Roles */
  success: string;
  successMuted: string;
  warning: string;
  warningMuted: string;
  danger: string;
  destructive: string;
  dangerMuted: string;

  /** Floating Chrome, Maps & Sheets */
  chromeOverlay: string;
  floatingMaterial: string;
  mapOverlay: string;
  sheetBackdrop: string;
  grabber: string;
}

/**
 * Material 3 Expressive — Dark Expedition Palette
 * Deep obsidian-pine tonal ladder with luminous emerald primary & warm terracotta tertiary.
 */
export const KIP_DARK_COLORS: KipColorPalette = {
  primary: '#7EE2BA',
  onPrimary: '#003826',
  primaryContainer: '#08523A',
  onPrimaryContainer: '#B4F8DC',

  secondary: '#B4CCC0',
  onSecondary: '#1F352C',
  secondaryContainer: '#2A4338',
  onSecondaryContainer: '#D0E9DC',

  tertiary: '#FFB87A',
  onTertiary: '#4B2500',
  tertiaryContainer: '#69370B',
  onTertiaryContainer: '#FFDCBE',

  background: '#0D1311',
  canvas: '#0D1311',
  surfaceContainerLowest: '#080D0B',
  surfaceContainerLow: '#141C19',
  surface: '#18211E',
  groupedSurface: '#18211E',
  surfaceContainer: '#18211E',
  surfaceContainerHigh: '#222D29',
  surfaceElevated: '#222D29',
  elevatedSurface: '#222D29',
  surfaceContainerHighest: '#2C3934',
  surfacePressed: '#2F3E38',
  segmentThumb: '#2C3934',

  outline: '#86958E',
  outlineVariant: 'rgba(180, 204, 192, 0.14)',
  separator: 'rgba(180, 204, 192, 0.12)',
  borderSubtle: 'rgba(180, 204, 192, 0.14)',
  border: 'rgba(180, 204, 192, 0.12)',

  tint: '#7EE2BA',
  tintMuted: 'rgba(126, 226, 186, 0.16)',
  accent: '#FFB87A',
  accentMuted: 'rgba(255, 184, 122, 0.16)',

  text: '#EBF3EF',
  textSecondary: '#A8B8B0',
  textMuted: '#A8B8B0',
  textTertiary: '#7C8E86',
  textInverse: '#003826',

  success: '#6AE0A8',
  successMuted: 'rgba(106, 224, 168, 0.16)',
  warning: '#FFB87A',
  warningMuted: 'rgba(255, 184, 122, 0.16)',
  danger: '#FFB4AB',
  destructive: '#FFB4AB',
  dangerMuted: 'rgba(255, 180, 171, 0.16)',

  chromeOverlay: 'rgba(20, 28, 25, 0.92)',
  floatingMaterial: 'rgba(24, 33, 30, 0.94)',
  mapOverlay: 'rgba(20, 28, 25, 0.92)',
  sheetBackdrop: '#141C19',
  grabber: 'rgba(180, 204, 192, 0.34)',
};

/**
 * Material 3 Expressive — Light Daylight Palette
 * Crisp warm-alabaster tonal ladder with deep trail-emerald primary & sunlit terracotta tertiary.
 */
export const KIP_LIGHT_COLORS: KipColorPalette = {
  primary: '#0B6E4F',
  onPrimary: '#FFFFFF',
  primaryContainer: '#BFF4DC',
  onPrimaryContainer: '#002116',

  secondary: '#4A6359',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#D6EBE1',
  onSecondaryContainer: '#0A2018',

  tertiary: '#A85214',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#FFDFC4',
  onTertiaryContainer: '#361600',

  background: '#F5F8F6',
  canvas: '#F5F8F6',
  surfaceContainerLowest: '#FFFFFF',
  surfaceContainerLow: '#EFF4F1',
  surface: '#FFFFFF',
  groupedSurface: '#FFFFFF',
  surfaceContainer: '#E9F0EC',
  surfaceContainerHigh: '#E1EAE5',
  surfaceElevated: '#E1EAE5',
  elevatedSurface: '#E1EAE5',
  surfaceContainerHighest: '#D8E3DD',
  surfacePressed: '#D4E1DA',
  segmentThumb: '#FFFFFF',

  outline: '#6F7E77',
  outlineVariant: 'rgba(11, 31, 24, 0.10)',
  separator: 'rgba(11, 31, 24, 0.08)',
  borderSubtle: 'rgba(11, 31, 24, 0.10)',
  border: 'rgba(11, 31, 24, 0.09)',

  tint: '#0B6E4F',
  tintMuted: 'rgba(11, 110, 79, 0.12)',
  accent: '#A85214',
  accentMuted: 'rgba(168, 82, 20, 0.12)',

  text: '#111C18',
  textSecondary: '#475951',
  textMuted: '#475951',
  textTertiary: '#63756D',
  textInverse: '#FFFFFF',

  success: '#127A54',
  successMuted: 'rgba(18, 122, 84, 0.12)',
  warning: '#A85214',
  warningMuted: 'rgba(168, 82, 20, 0.12)',
  danger: '#BA1A1A',
  destructive: '#BA1A1A',
  dangerMuted: 'rgba(186, 26, 26, 0.12)',

  chromeOverlay: 'rgba(255, 255, 255, 0.94)',
  floatingMaterial: 'rgba(255, 255, 255, 0.96)',
  mapOverlay: 'rgba(255, 255, 255, 0.94)',
  sheetBackdrop: '#F5F8F6',
  grabber: 'rgba(17, 28, 24, 0.22)',
};

/**
 * Material 3 Expressive semantic icon container fills.
 */
export const KIP_ICON_BADGE_COLORS = {
  maps: '#0F6D8C',
  ai: '#0B6E4F',
  privacy: '#B55B1A',
  sync: '#2B5EA8',
  preferences: '#4A6359',
  updates: '#5659A8',
  record: '#C43E3E',
  explore: '#197A68',
} as const;

/**
 * Strict 8pt-aligned spatial rhythm (4 / 8 / 12 / 16 / 20 / 24 / 32).
 */
export const KIP_SPACING = {
  xxs: 4,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  section: 20,
  xl: 24,
  xxl: 32,
} as const;

/**
 * Concentric Shape Scale (SwiftUI outer - padding = inner + M3 Expressive).
 */
export const KIP_RADII = {
  xs: 8,
  iconBadge: 12,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  sheet: 28,
  pill: 999,
} as const;

/**
 * Emil Kowalski-inspired tactile spring configs (fast press-in, crisp settle, zero sluggishness).
 */
export const KIP_SPRING = {
  pressIn: { tension: 420, friction: 28, useNativeDriver: true },
  pressOut: { tension: 320, friction: 22, useNativeDriver: true },
} as const;

export const KIP_HAIRLINE = StyleSheet.hairlineWidth;
/** Android Material 3 minimum touch target (48dp). */
export const KIP_TOUCH_TARGET = 48;

export const KIP_TABULAR_NUMS: Pick<TextStyle, 'fontVariant'> = {
  fontVariant: ['tabular-nums'],
};

/**
 * Material 3 Expressive Type Scale (Display / Headline / Title / Body / Label).
 * Includes legacy aliases for backwards compatibility.
 */
export const KIP_TYPOGRAPHY = {
  largeTitle: {
    fontSize: 32,
    fontWeight: '800' as const,
    lineHeight: 38,
    letterSpacing: -0.6,
  },
  title1: {
    fontSize: 26,
    fontWeight: '700' as const,
    lineHeight: 32,
    letterSpacing: -0.4,
  },
  title2: {
    fontSize: 20,
    fontWeight: '700' as const,
    lineHeight: 26,
    letterSpacing: -0.25,
  },
  headline: {
    fontSize: 16,
    fontWeight: '600' as const,
    lineHeight: 22,
    letterSpacing: -0.1,
  },
  body: {
    fontSize: 15,
    fontWeight: '400' as const,
    lineHeight: 22,
    letterSpacing: 0,
  },
  subhead: {
    fontSize: 13,
    fontWeight: '500' as const,
    lineHeight: 18,
    letterSpacing: 0.1,
  },
  footnote: {
    fontSize: 12,
    fontWeight: '500' as const,
    lineHeight: 16,
    letterSpacing: 0.15,
  },
  caption: {
    fontSize: 11,
    fontWeight: '700' as const,
    lineHeight: 14,
    letterSpacing: 0.3,
  },
  metricHero: {
    fontSize: 60,
    fontWeight: '800' as const,
    lineHeight: 66,
    letterSpacing: -1.8,
    fontVariant: ['tabular-nums'] as const,
  },
  metricValue: {
    fontSize: 24,
    fontWeight: '700' as const,
    lineHeight: 30,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'] as const,
  },
  // Backwards-compatible aliases
  h1: {
    fontSize: 26,
    fontWeight: '700' as const,
    lineHeight: 32,
    letterSpacing: -0.4,
  },
  h2: {
    fontSize: 20,
    fontWeight: '700' as const,
    lineHeight: 26,
    letterSpacing: -0.25,
  },
  h3: {
    fontSize: 16,
    fontWeight: '600' as const,
    lineHeight: 22,
    letterSpacing: -0.1,
  },
  metric: {
    fontSize: 26,
    fontWeight: '700' as const,
    lineHeight: 32,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'] as const,
  },
} as const;

export function getFloatingShadow(isDark: boolean): ViewStyle {
  return {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: isDark ? 0.36 : 0.12,
    shadowRadius: 18,
    elevation: 6,
  };
}

export const KIP_BRAND = {
  name: 'KIP',
  fullName: 'Knowledgeable Intelligent Pathfinder',
  tagline: 'FIND YOUR WAY. KEEP YOUR JOURNEY.',
} as const;
