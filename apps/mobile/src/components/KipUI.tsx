import React from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useKipTheme } from '../theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../theme/tokens';

export function KipCard({
  children,
  style,
  elevated = false,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  elevated?: boolean;
}) {
  const { colors } = useKipTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: elevated ? colors.surfaceElevated : colors.surface,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function KipBadge({
  label,
  tone = 'secondary',
  icon,
}: {
  label: string;
  tone?: 'secondary' | 'accent' | 'danger' | 'neutral';
  icon?: React.ReactNode;
}) {
  const { colors } = useKipTheme();
  const map = {
    secondary: { bg: 'rgba(166, 232, 207, 0.14)', fg: colors.secondary },
    accent: { bg: 'rgba(240, 201, 135, 0.16)', fg: colors.accent },
    danger: { bg: 'rgba(232, 122, 122, 0.16)', fg: colors.danger },
    neutral: { bg: colors.surfaceElevated, fg: colors.textMuted },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: map.bg }]}>
      {icon}
      <Text style={[KIP_TYPOGRAPHY.caption, { color: map.fg, fontWeight: '600' }]}>
        {label}
      </Text>
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useKipTheme();
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted, marginTop: 2 }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.secondary, fontWeight: '700' }]}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: KIP_SPACING.lg,
    borderRadius: KIP_RADII.lg,
    borderWidth: 1,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: KIP_RADII.pill,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: KIP_SPACING.sm,
  },
});
