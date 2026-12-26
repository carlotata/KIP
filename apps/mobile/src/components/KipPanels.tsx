import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useKipTheme } from '../theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_RADII,
  KIP_SPACING,
  KIP_TYPOGRAPHY,
} from '../theme/tokens';

/**
 * Shared landing-page building blocks: the dark handheld lens header, mono
 * kickers ("01 / MAPS") and flat cartridge panels with a 3px base shadow.
 */

export function Kicker({
  children,
  tone = 'primary',
}: {
  children: React.ReactNode;
  tone?: 'primary' | 'accent' | 'muted';
}) {
  const { colors } = useKipTheme();
  const color =
    tone === 'accent' ? colors.accent : tone === 'muted' ? colors.textSecondary : colors.primary;
  return <Text style={[styles.kicker, { color }]}>{children}</Text>;
}

export function KipChip({
  label,
  live = false,
}: {
  label: string;
  live?: boolean;
}) {
  const { colors } = useKipTheme();
  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: live ? colors.primaryContainer : colors.surfaceContainerHigh,
        },
      ]}
    >
      <Text
        style={[
          styles.chipText,
          { color: live ? colors.onPrimaryContainer : colors.textSecondary },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function KipLensHeader({
  title,
  subtitle,
  statusLabel = 'GPS LOCK',
  chips = [],
  mascot,
  rightAccessory,
  includeTopInset = false,
  topInset = 0,
}: {
  title: string;
  subtitle?: string;
  statusLabel?: string;
  chips?: Array<{ label: string; live?: boolean }>;
  mascot?: React.ReactNode;
  rightAccessory?: React.ReactNode;
  includeTopInset?: boolean;
  topInset?: number;
}) {
  const { colors } = useKipTheme();
  return (
    <View
      style={[
        styles.bezel,
        {
          backgroundColor: colors.bezel,
          marginTop: includeTopInset ? Math.max(topInset + 12, 18) : 0,
        },
      ]}
    >
      <View style={styles.lensHeader}>
        <View style={styles.gpsLock}>
          <View style={styles.gpsLed} />
          <Text style={styles.lensMono}>{statusLabel}</Text>
        </View>
        <Text style={styles.lensMono} numberOfLines={1}>
          KIP POCKET
        </Text>
      </View>

      <View
        style={[
          styles.lensScreen,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {mascot}
        <View style={styles.lensTextCol}>
          <Text style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[
                KIP_TYPOGRAPHY.footnote,
                { color: colors.textSecondary, marginTop: 2 },
              ]}
              numberOfLines={2}
            >
              {subtitle}
            </Text>
          ) : null}
          {chips.length > 0 ? (
            <View style={styles.chipRow}>
              {chips.map((chip) => (
                <KipChip key={chip.label} label={chip.label} live={chip.live} />
              ))}
            </View>
          ) : null}
        </View>
        {rightAccessory}
      </View>
    </View>
  );
}

export function SetupPanel({
  kicker,
  title,
  caption,
  footer,
  actionLabel,
  onAction,
  children,
  style,
}: {
  kicker: string;
  title: string;
  caption?: string;
  footer?: string;
  actionLabel?: string;
  onAction?: () => void;
  children: React.ReactNode;
  style?: object;
}) {
  const { colors } = useKipTheme();
  return (
    <View style={[styles.panel, style]}>
      <View style={styles.panelHeaderRow}>
        <Kicker>{kicker}</Kicker>
        {actionLabel && onAction ? (
          <Pressable
            onPress={onAction}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
          >
            <Kicker tone="accent">{actionLabel}</Kicker>
          </Pressable>
        ) : null}
      </View>
      <Text style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}>{title}</Text>
      {caption ? (
        <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.textSecondary }]}>
          {caption}
        </Text>
      ) : null}

      <View
        style={[
          styles.panelCard,
          {
            backgroundColor: colors.surfaceContainerLow,
            borderColor: colors.border,
            borderBottomColor: colors.shellShadow,
          },
        ]}
      >
        {children}
      </View>

      {footer ? (
        <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.textSecondary }]}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export function SetupRow({
  title,
  subtitle,
  icon,
  accessory,
  onPress,
  last = false,
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  accessory?: React.ReactNode;
  onPress?: () => void;
  last?: boolean;
  children?: React.ReactNode;
}) {
  const { colors } = useKipTheme();
  const content = (
    <View>
      <View
        style={[
          styles.rowInner,
          last ? null : { borderBottomWidth: 1, borderBottomColor: colors.outlineVariant },
        ]}
      >
        {icon ? (
          <View style={[styles.rowIcon, { backgroundColor: colors.surfaceContainerHigh }]}>
            {icon}
          </View>
        ) : null}
        <View style={styles.rowTextCol}>
          <Text
            style={[KIP_TYPOGRAPHY.body, { color: colors.text, fontWeight: '700' }]}
            numberOfLines={2}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[
                KIP_TYPOGRAPHY.footnote,
                { color: colors.textSecondary, marginTop: 1 },
              ]}
              numberOfLines={2}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        {accessory ? <View style={styles.rowAccessory}>{accessory}</View> : null}
      </View>
      {children}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.surfacePressed : 'transparent',
      })}
    >
      {content}
    </Pressable>
  );
}

/** A full-width row that holds free content (charts, meters, forms). */
export function PanelBlock({
  children,
  last = false,
}: {
  children: React.ReactNode;
  last?: boolean;
}) {
  const { colors } = useKipTheme();
  return (
    <View
      style={[
        styles.blockInner,
        last ? null : { borderBottomWidth: 1, borderBottomColor: colors.outlineVariant },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  chip: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  chipText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  bezel: {
    borderRadius: 22,
    padding: 12,
    gap: 8,
  },
  lensHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 2,
  },
  gpsLock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  gpsLed: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#7EE2BA',
  },
  lensMono: {
    color: 'rgba(235, 243, 239, 0.85)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  lensScreen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: KIP_BORDER_WIDTH,
    padding: 12,
  },
  lensTextCol: { flex: 1, minWidth: 0 },
  chipRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  panel: { gap: 6 },
  panelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  panelCard: {
    marginTop: 4,
    borderRadius: KIP_RADII.lg,
    borderWidth: KIP_BORDER_WIDTH,
    borderBottomWidth: 3.5,
    overflow: 'hidden',
  },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    minHeight: 56,
  },
  rowIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextCol: { flex: 1, minWidth: 0 },
  rowAccessory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  blockInner: {
    paddingHorizontal: KIP_SPACING.md,
    paddingVertical: KIP_SPACING.md,
  },
});
