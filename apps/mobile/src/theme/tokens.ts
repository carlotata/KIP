import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

export interface KipColorPalette {
  /** Brand & Container Roles (synced with apps/web/styles.css) */
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  primaryShadow: string;

  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;

  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;

  /** Warm Trail-Map Paper / Game Boy DMG Cartridge Surface Ladder */
  background: string;
  canvas: string;
  topoLine: string;
  shell: string;
  shellShadow: string;
  bezel: string;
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

  /** Crisp Tactile Outlines & Hairlines */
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
 * KIP Dark Expedition Palette — exact match to apps/web/styles.css [data-theme="dark"]
 * Deep obsidian-pine trail canvas with luminous emerald primary & warm terracotta accent.
 */
export const KIP_DARK_COLORS: KipColorPalette = {
  primary: '#7EE2BA',
  onPrimary: '#003826',
  primaryContainer: '#08523A',
  onPrimaryContainer: '#B4F8DC',
  primaryShadow: '#3D9975',

  secondary: '#B4CCC0',
  onSecondary: '#1F352C',
  secondaryContainer: '#23362E',
  onSecondaryContainer: '#D0E9DC',

  tertiary: '#FF9F5A',
  onTertiary: '#3D1D00',
  tertiaryContainer: '#4E270B',
  onTertiaryContainer: '#FFE1CC',

  background: '#0C1210',
  canvas: '#0C1210',
  topoLine: 'rgba(126, 226, 186, 0.08)',
  shell: '#1A231F',
  shellShadow: '#0A0F0D',
  bezel: '#0D1311',
  surfaceContainerLowest: '#0A0F0D',
  surfaceContainerLow: '#141D19',
  surface: '#141D19',
  groupedSurface: '#141D19',
  surfaceContainer: '#1A231F',
  surfaceContainerHigh: '#1F2B26',
  surfaceElevated: '#1F2B26',
  elevatedSurface: '#1F2B26',
  surfaceContainerHighest: '#27352F',
  surfacePressed: '#26342E',
  segmentThumb: '#27352F',

  outline: '#7B9187',
  outlineVariant: 'rgba(180, 204, 192, 0.16)',
  separator: 'rgba(180, 204, 192, 0.14)',
  borderSubtle: 'rgba(180, 204, 192, 0.16)',
  border: 'rgba(180, 204, 192, 0.18)',

  tint: '#7EE2BA',
  tintMuted: 'rgba(126, 226, 186, 0.16)',
  accent: '#FF9F5A',
  accentMuted: 'rgba(255, 159, 90, 0.16)',

  text: '#EBF3EF',
  textSecondary: '#9EB1A8',
  textMuted: '#9EB1A8',
  textTertiary: '#73877E',
  textInverse: '#003826',

  success: '#6AE0A8',
  successMuted: 'rgba(106, 224, 168, 0.16)',
  warning: '#FF9F5A',
  warningMuted: 'rgba(255, 159, 90, 0.16)',
  danger: '#FFB4AB',
  destructive: '#FFB4AB',
  dangerMuted: 'rgba(255, 180, 171, 0.16)',

  chromeOverlay: 'rgba(20, 29, 25, 0.94)',
  floatingMaterial: 'rgba(20, 29, 25, 0.95)',
  mapOverlay: 'rgba(20, 29, 25, 0.94)',
  sheetBackdrop: '#141D19',
  grabber: 'rgba(180, 204, 192, 0.36)',
};

/**
 * KIP Daylight Trail-Map Palette — exact match to apps/web/styles.css :root
 * Warm physical trail-map paper (#EEF1EA) + Game Boy DMG cartridge tones (#E0E3D8 / #F7F9F4).
 */
export const KIP_LIGHT_COLORS: KipColorPalette = {
  primary: '#0B6E4F',
  onPrimary: '#FFFFFF',
  primaryContainer: '#BFF4DC',
  onPrimaryContainer: '#002116',
  primaryShadow: '#074934',

  secondary: '#4B5C54',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#D7E8DF',
  onSecondaryContainer: '#0A2018',

  tertiary: '#C4581A',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#FFE1CC',
  onTertiaryContainer: '#361600',

  background: '#EEF1EA',
  canvas: '#EEF1EA',
  topoLine: 'rgba(11, 110, 79, 0.09)',
  shell: '#E0E3D8',
  shellShadow: '#C3C8B9',
  bezel: '#27312C',
  surfaceContainerLowest: '#FFFFFF',
  surfaceContainerLow: '#F7F9F4',
  surface: '#F7F9F4',
  groupedSurface: '#F7F9F4',
  surfaceContainer: '#E8ECE3',
  surfaceContainerHigh: '#DFE5DB',
  surfaceElevated: '#F7F9F4',
  elevatedSurface: '#F7F9F4',
  surfaceContainerHighest: '#D4DCD0',
  surfacePressed: '#D7DFD3',
  segmentThumb: '#F7F9F4',

  outline: '#65766E',
  outlineVariant: 'rgba(19, 28, 24, 0.14)',
  separator: 'rgba(19, 28, 24, 0.12)',
  borderSubtle: 'rgba(19, 28, 24, 0.14)',
  border: 'rgba(19, 28, 24, 0.16)',

  tint: '#0B6E4F',
  tintMuted: 'rgba(11, 110, 79, 0.12)',
  accent: '#C4581A',
  accentMuted: 'rgba(196, 88, 26, 0.12)',

  text: '#131C18',
  textSecondary: '#4B5C54',
  textMuted: '#4B5C54',
  textTertiary: '#63756D',
  textInverse: '#FFFFFF',

  success: '#0B6E4F',
  successMuted: 'rgba(11, 110, 79, 0.12)',
  warning: '#C4581A',
  warningMuted: 'rgba(196, 88, 26, 0.12)',
  danger: '#BA1A1A',
  destructive: '#BA1A1A',
  dangerMuted: 'rgba(186, 26, 26, 0.12)',

  chromeOverlay: 'rgba(247, 249, 244, 0.94)',
  floatingMaterial: 'rgba(247, 249, 244, 0.96)',
  mapOverlay: 'rgba(247, 249, 244, 0.94)',
  sheetBackdrop: '#F7F9F4',
  grabber: 'rgba(19, 28, 24, 0.24)',
};

/**
 * Semantic instrument icon container fills (matches landing page cartridge accents).
 */
export const KIP_ICON_BADGE_COLORS = {
  maps: '#0F6D8C',
  ai: '#0B6E4F',
  privacy: '#C4581A',
  notifications: '#2E6F5E',
  preferences: '#4B5C54',
  updates: '#0B6E4F',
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
 * Restrained Shape Scale — logical hierarchy instead of excessive nested radii.
 */
export const KIP_RADII = {
  xs: 6,
  iconBadge: 10,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  sheet: 24,
  pill: 999,
} as const;

/**
 * Landing-page-matched font families (Space Grotesk, Plus Jakarta Sans, JetBrains Mono).
 */
export const KIP_FONTS = {
  display: 'SpaceGrotesk_700Bold',
  displaySemi: 'SpaceGrotesk_600SemiBold',
  body: 'PlusJakartaSans_500Medium',
  bodyRegular: 'PlusJakartaSans_400Regular',
  bodySemi: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
  mono: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
} as const;

/**
 * Emil Kowalski-inspired tactile spring configs (fast press-in, crisp settle).
 */
export const KIP_SPRING = {
  pressIn: { tension: 420, friction: 28, useNativeDriver: true },
  pressOut: { tension: 320, friction: 22, useNativeDriver: true },
} as const;

export const KIP_HAIRLINE = StyleSheet.hairlineWidth;
/** Clean 1px structural border. */
export const KIP_BORDER_WIDTH = 1;
/** Android Material 3 minimum touch target (48dp). */
export const KIP_TOUCH_TARGET = 48;
/** Bottom space a tab screen keeps clear for the floating tab pill overlay. */
export const KIP_TAB_BAR_CLEARANCE = 68;

export const KIP_TABULAR_NUMS: Pick<TextStyle, 'fontVariant'> = {
  fontVariant: ['tabular-nums'],
};

/**
 * KIP Type Scale — matched to apps/web/styles.css
 * (Space Grotesk display, Plus Jakarta Sans body, JetBrains Mono labels/metrics).
 */
export const KIP_TYPOGRAPHY = {
  largeTitle: {
    fontFamily: KIP_FONTS.display,
    fontSize: 28,
    fontWeight: '700' as const,
    lineHeight: 34,
    letterSpacing: -0.6,
  },
  title1: {
    fontFamily: KIP_FONTS.display,
    fontSize: 22,
    fontWeight: '700' as const,
    lineHeight: 28,
    letterSpacing: -0.4,
  },
  title2: {
    fontFamily: KIP_FONTS.display,
    fontSize: 18,
    fontWeight: '700' as const,
    lineHeight: 24,
    letterSpacing: -0.25,
  },
  headline: {
    fontFamily: KIP_FONTS.bodyBold,
    fontSize: 15,
    fontWeight: '700' as const,
    lineHeight: 21,
    letterSpacing: -0.1,
  },
  body: {
    fontFamily: KIP_FONTS.body,
    fontSize: 15,
    fontWeight: '500' as const,
    lineHeight: 22,
    letterSpacing: 0,
  },
  subhead: {
    fontFamily: KIP_FONTS.bodySemi,
    fontSize: 13,
    fontWeight: '600' as const,
    lineHeight: 18,
    letterSpacing: 0,
  },
  footnote: {
    fontFamily: KIP_FONTS.body,
    fontSize: 12,
    fontWeight: '500' as const,
    lineHeight: 17,
    letterSpacing: 0.05,
  },
  caption: {
    fontFamily: KIP_FONTS.monoBold,
    fontSize: 11,
    fontWeight: '700' as const,
    lineHeight: 14,
    letterSpacing: 0.4,
  },
  metricHero: {
    fontFamily: KIP_FONTS.display,
    fontSize: 54,
    fontWeight: '700' as const,
    lineHeight: 60,
    letterSpacing: -1.6,
    fontVariant: ['tabular-nums'] as const,
  },
  metricValue: {
    fontFamily: KIP_FONTS.display,
    fontSize: 22,
    fontWeight: '700' as const,
    lineHeight: 28,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'] as const,
  },
  h1: {
    fontFamily: KIP_FONTS.display,
    fontSize: 22,
    fontWeight: '700' as const,
    lineHeight: 28,
    letterSpacing: -0.4,
  },
  h2: {
    fontFamily: KIP_FONTS.display,
    fontSize: 18,
    fontWeight: '700' as const,
    lineHeight: 24,
    letterSpacing: -0.25,
  },
  h3: {
    fontFamily: KIP_FONTS.bodyBold,
    fontSize: 15,
    fontWeight: '700' as const,
    lineHeight: 21,
    letterSpacing: -0.1,
  },
  metric: {
    fontFamily: KIP_FONTS.display,
    fontSize: 22,
    fontWeight: '700' as const,
    lineHeight: 28,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'] as const,
  },
} as const;

export function getFloatingShadow(isDark: boolean): ViewStyle {
  return {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: isDark ? 0.4 : 0.12,
    shadowRadius: 16,
    elevation: 6,
  };
}

export const KIP_BRAND = {
  name: 'KIP',
  fullName: 'Knowledgeable Intelligent Pathfinder',
  tagline: 'FIND YOUR WAY. KEEP YOUR JOURNEY.',
} as const;
