import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useKipTheme } from '../theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TYPOGRAPHY,
} from '../theme/tokens';

export interface DownloadProgressTileProps {
  progressPct: number;
  label?: string | null;
  note?: string;
  cancelling?: boolean;
  onCancel?: () => void;
  /** Extra bottom space so the tile sits above the floating tab bar. */
  bottomOffset?: number;
}

/**
 * Loader tile shown over the map while tiles download. It always shows the
 * percentage, because the native pack reports real progress.
 */
export function DownloadProgressTile({
  progressPct,
  label,
  note = 'You can switch apps. The download keeps running in the background.',
  cancelling = false,
  onCancel,
  bottomOffset = 0,
}: DownloadProgressTileProps) {
  const { colors } = useKipTheme();
  const pct = Math.max(0, Math.min(100, Math.round(progressPct)));
  // At the end the last tiles and the save step take time. Say so, instead
  // of leaving a bar that looks stuck.
  const displayNote =
    pct >= 97 ? 'Almost done. KIP is saving the map to your device.' : note;

  return (
    <View
      style={[
        styles.tile,
        {
          bottom: KIP_SPACING.sm + bottomOffset,
          backgroundColor: colors.shell,
          borderColor: colors.border,
          borderBottomColor: colors.shellShadow,
        },
      ]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: pct }}
    >
      <View style={styles.headerRow}>
        <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
          DOWNLOADING OFFLINE MAP
        </Text>
        <Text
          style={[
            KIP_TYPOGRAPHY.title2,
            KIP_TABULAR_NUMS,
            { color: colors.primary },
          ]}
        >
          {pct}%
        </Text>
      </View>

      <View style={[styles.bar, { backgroundColor: colors.border }]}>
        <View
          style={[styles.barFill, { backgroundColor: colors.primary, width: `${pct}%` }]}
        />
      </View>

      {label ? (
        <Text
          style={[KIP_TYPOGRAPHY.footnote, { color: colors.text, fontWeight: '700' }]}
          numberOfLines={1}
        >
          {label}
        </Text>
      ) : null}

      <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
        {displayNote}
      </Text>

      {onCancel ? (
        <Pressable
          onPress={onCancel}
          disabled={cancelling}
          accessibilityRole="button"
          accessibilityLabel="Cancel map download"
          style={({ pressed }) => [
            styles.cancelBtn,
            {
              backgroundColor:
                pressed || cancelling ? colors.surfacePressed : colors.surface,
              borderColor: colors.border,
              opacity: cancelling ? 0.6 : 1,
            },
          ]}
        >
          <Text
            style={[
              KIP_TYPOGRAPHY.caption,
              { color: colors.danger, fontWeight: '800' },
            ]}
          >
            {cancelling ? 'CANCELLING…' : 'CANCEL DOWNLOAD'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    position: 'absolute',
    left: KIP_SPACING.sm,
    right: KIP_SPACING.sm,
    bottom: KIP_SPACING.sm,
    borderRadius: KIP_RADII.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bar: {
    height: 10,
    borderRadius: 6,
    overflow: 'hidden',
  },
  barFill: {
    height: 10,
  },
  cancelBtn: {
    alignSelf: 'flex-start',
    minHeight: 32,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: KIP_BORDER_WIDTH,
  },
});
