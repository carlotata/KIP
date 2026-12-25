import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

export interface KipColorPalette {
  /** Brand anchor & deep cartographic backdrop */
  primary: string;
  /** Primary interactive tint (alias of `secondary` for backwards compatibility) */
  tint: string;
  secondary: string;
  tintMuted: string;
  /** Warm amber accent (offline status, compass, privacy highlights) */
  accent: string;
  accentMuted: string;
  /** Primary app canvas behind grouped lists and screens */
  background: string;
  canvas: string;
  /** Secondary grouped surface (InsetGroupedSection, sheets, tab bar) */
  surface: string;
  groupedSurface: string;
  /** Tertiary elevated surface (segmented wells, chips, inputs) */
  surfaceElevated: string;
  elevatedSurface: string;
  /** Instant highlight fill for pressed list rows */
  surfacePressed: string;
  /** Elevated thumb fill inside SegmentedControl */
  segmentThumb: string;
  /** Hairline 0.5pt separators & subtle chrome borders */
  separator: string;
  borderSubtle: string;
  border: string;
  /** Typography hierarchy (WCAG AA compliant in both modes) */
  text: string;
  textSecondary: string;
  textMuted: string;
  textTertiary: string;
  textInverse: string;
  /** Semantic feedback roles */
  success: string;
  successMuted: string;
  warning: string;
  warningMuted: string;
  danger: string;
  destructive: string;
  dangerMuted: string;
  /** Translucent floating surfaces & bottom sheets */
  chromeOverlay: string;
  floatingMaterial: string;
  mapOverlay: string;
  sheetBackdrop: string;
  grabber: string;
}

/**
 * Official KIP Dark-First Palette (iOS-native tonal surface ladder).
 */
export const KIP_DARK_COLORS: KipColorPalette = {
  primary: '#0F2128',
  tint: '#A6E8CF',
  secondary: '#A6E8CF',
  tintMuted: 'rgba(166, 232, 207, 0.14)',
  accent: '#F0C987',
  accentMuted: 'rgba(240, 201, 135, 0.16)',
  background: '#0B1418',
  canvas: '#0B1418',
  surface: '#132026',
  groupedSurface: '#132026',
  surfaceElevated: '#1B2C33',
  elevatedSurface: '#1B2C33',
  surfacePressed: '#1F333B',
  segmentThumb: 'rgba(243, 247, 245, 0.14)',
  separator: 'rgba(243, 247, 245, 0.09)',
  borderSubtle: 'rgba(243, 247, 245, 0.12)',
  border: 'rgba(243, 247, 245, 0.10)',
  text: '#F3F7F5',
  textSecondary: '#8FA6AD',
  textMuted: '#8FA6AD',
  textTertiary: '#738D96',
  textInverse: '#0B1418',
  success: '#5CD6A4',
  successMuted: 'rgba(92, 214, 164, 0.15)',
  warning: '#F0C987',
  warningMuted: 'rgba(240, 201, 135, 0.16)',
  danger: '#F27474',
  destructive: '#F27474',
  dangerMuted: 'rgba(242, 116, 116, 0.16)',
  chromeOverlay: 'rgba(19, 32, 38, 0.88)',
  floatingMaterial: 'rgba(19, 32, 38, 0.88)',
  mapOverlay: 'rgba(19, 32, 38, 0.88)',
  sheetBackdrop: 'rgba(11, 20, 24, 0.95)',
  grabber: 'rgba(243, 247, 245, 0.28)',
};

/**
 * First-class Light Mode equivalent with crisp contrast and soft tonal elevation.
 */
export const KIP_LIGHT_COLORS: KipColorPalette = {
  primary: '#0F2128',
  tint: '#127A5C',
  secondary: '#127A5C',
  tintMuted: 'rgba(18, 122, 92, 0.12)',
  accent: '#8C550A',
  accentMuted: 'rgba(140, 85, 10, 0.12)',
  background: '#F2F6F4',
  canvas: '#F2F6F4',
  surface: '#FFFFFF',
  groupedSurface: '#FFFFFF',
  surfaceElevated: '#E7EFEC',
  elevatedSurface: '#E7EFEC',
  surfacePressed: '#E2EBE7',
  segmentThumb: '#FFFFFF',
  separator: 'rgba(11, 20, 24, 0.09)',
  borderSubtle: 'rgba(11, 20, 24, 0.10)',
  border: 'rgba(11, 20, 24, 0.09)',
  text: '#0B1418',
  textSecondary: '#4C646B',
  textMuted: '#4C646B',
  textTertiary: '#5C747B',
  textInverse: '#FFFFFF',
  success: '#15805B',
  successMuted: 'rgba(21, 128, 91, 0.12)',
  warning: '#8C550A',
  warningMuted: 'rgba(140, 85, 10, 0.12)',
  danger: '#C93636',
  destructive: '#C93636',
  dangerMuted: 'rgba(201, 54, 54, 0.12)',
  chromeOverlay: 'rgba(255, 255, 255, 0.90)',
  floatingMaterial: 'rgba(255, 255, 255, 0.90)',
  mapOverlay: 'rgba(255, 255, 255, 0.90)',
  sheetBackdrop: 'rgba(247, 250, 249, 0.97)',
  grabber: 'rgba(11, 20, 24, 0.22)',
};

/**
 * Cohesive iOS Settings rounded-square icon tile fills (30x30pt, radius 8).
 */
export const KIP_ICON_BADGE_COLORS = {
  maps: '#2B7A9E',
  ai: '#1E8A6E',
  privacy: '#C98A2E',
  sync: '#3E6FB8',
  preferences: '#627882',
  updates: '#5D6BB5',
  record: '#D65A5A',
  explore: '#2E8B7A',
} as const;

/**
 * Consistent 4pt spacing scale (4 / 8 / 12 / 16 / 20 / 24 / 32).
 */
export const KIP_SPACING = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  section: 20,
  xl: 24,
  xxl: 32,
} as const;

/**
 * Squircle-inspired iOS corner radii (12 / 16 / 22 / 28 / 999).
 */
export const KIP_RADII = {
  xs: 7,
  iconBadge: 8,
  sm: 10,
  md: 12,
  lg: 16,
  xl: 22,
  sheet: 28,
  pill: 999,
} as const;

export const KIP_HAIRLINE = StyleSheet.hairlineWidth;
export const KIP_TOUCH_TARGET = 44;

export const KIP_TABULAR_NUMS: Pick<TextStyle, 'fontVariant'> = {
  fontVariant: ['tabular-nums'],
};

/**
 * iOS-proportioned typography ramp (strict 11pt floor).
 * Retains h1/h2/h3/metric keys for backwards compatibility with existing screens.
 */
export const KIP_TYPOGRAPHY = {
  largeTitle: {
    fontSize: 34,
    fontWeight: '700' as const,
    lineHeight: 41,
    letterSpacing: -0.4,
  },
  title1: {
    fontSize: 28,
    fontWeight: '700' as const,
    lineHeight: 34,
    letterSpacing: -0.3,
  },
  title2: {
    fontSize: 22,
    fontWeight: '700' as const,
    lineHeight: 28,
    letterSpacing: -0.25,
  },
  headline: {
    fontSize: 17,
    fontWeight: '600' as const,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  body: {
    fontSize: 15,
    fontWeight: '400' as const,
    lineHeight: 21,
    letterSpacing: -0.1,
  },
  subhead: {
    fontSize: 13,
    fontWeight: '500' as const,
    lineHeight: 18,
    letterSpacing: 0,
  },
  footnote: {
    fontSize: 12,
    fontWeight: '500' as const,
    lineHeight: 16,
    letterSpacing: 0,
  },
  caption: {
    fontSize: 11,
    fontWeight: '600' as const,
    lineHeight: 14,
    letterSpacing: 0.1,
  },
  metricHero: {
    fontSize: 56,
    fontWeight: '800' as const,
    lineHeight: 62,
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'] as const,
  },
  metricValue: {
    fontSize: 24,
    fontWeight: '700' as const,
    lineHeight: 29,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'] as const,
  },
  // Backwards-compatible aliases
  h1: {
    fontSize: 28,
    fontWeight: '700' as const,
    lineHeight: 34,
    letterSpacing: -0.3,
  },
  h2: {
    fontSize: 22,
    fontWeight: '700' as const,
    lineHeight: 28,
    letterSpacing: -0.25,
  },
  h3: {
    fontSize: 17,
    fontWeight: '600' as const,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  metric: {
    fontSize: 28,
    fontWeight: '700' as const,
    lineHeight: 34,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'] as const,
  },
} as const;

export function getFloatingShadow(isDark: boolean): ViewStyle {
  return {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: isDark ? 0.34 : 0.1,
    shadowRadius: 16,
    elevation: 8,
  };
}

export const KIP_BRAND = {
  name: 'KIP',
  fullName: 'Knowledgeable Intelligent Pathfinder',
  tagline: 'FIND YOUR WAY. KEEP YOUR JOURNEY.',
} as const;
