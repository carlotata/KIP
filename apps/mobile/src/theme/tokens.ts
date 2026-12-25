export interface KipColorPalette {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  text: string;
  textMuted: string;
  textInverse: string;
  success: string;
  warning: string;
  danger: string;
  mapOverlay: string;
}

/**
 * Official KIP Dark-First Palette (default visual direction).
 */
export const KIP_DARK_COLORS: KipColorPalette = {
  primary: '#142B32',
  secondary: '#A6E8CF',
  accent: '#F0C987',
  background: '#101B20',
  surface: '#1A2A30',
  surfaceElevated: '#22363E',
  border: '#2B424B',
  text: '#F3F7F5',
  textMuted: '#9FB3B9',
  textInverse: '#101B20',
  success: '#6AD8A8',
  warning: '#F0C987',
  danger: '#E87A7A',
  mapOverlay: 'rgba(16, 27, 32, 0.90)',
};

export const KIP_LIGHT_COLORS: KipColorPalette = {
  primary: '#142B32',
  secondary: '#1D7A5F',
  accent: '#B87A1E',
  background: '#F4F8F6',
  surface: '#FFFFFF',
  surfaceElevated: '#EBF2EF',
  border: '#D0DFD9',
  text: '#101B20',
  textMuted: '#4A6168',
  textInverse: '#F3F7F5',
  success: '#1D7A5F',
  warning: '#B87A1E',
  danger: '#C23B3B',
  mapOverlay: 'rgba(255, 255, 255, 0.92)',
};

export const KIP_SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const KIP_RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const KIP_TYPOGRAPHY = {
  h1: { fontSize: 26, fontWeight: '700' as const, lineHeight: 32 },
  h2: { fontSize: 20, fontWeight: '700' as const, lineHeight: 26 },
  h3: { fontSize: 16, fontWeight: '600' as const, lineHeight: 22 },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
  caption: { fontSize: 12, fontWeight: '500' as const, lineHeight: 16 },
  metric: { fontSize: 28, fontWeight: '700' as const, lineHeight: 34 },
} as const;

export const KIP_BRAND = {
  name: 'KIP',
  fullName: 'Knowledgeable Intelligent Pathfinder',
  tagline: 'FIND YOUR WAY. KEEP YOUR JOURNEY.',
} as const;
