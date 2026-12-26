import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useKipTheme } from '../theme/ThemeProvider';
import { KIP_RADII, KIP_TABULAR_NUMS, KIP_TYPOGRAPHY } from '../theme/tokens';

export interface KipRadiusSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onChange: (radiusKm: number) => void;
}

/**
 * Free radius scale. The user drags or taps anywhere on the track, and the
 * value snaps to whole kilometres between min and max.
 */
export function KipRadiusSlider({
  value,
  min,
  max,
  step = 1,
  disabled = false,
  onChange,
}: KipRadiusSliderProps) {
  const { colors } = useKipTheme();
  const [trackWidth, setTrackWidth] = useState(0);

  const clamped = Math.max(min, Math.min(max, value));
  const ratio = (clamped - min) / Math.max(1, max - min);

  const updateFromX = (x: number) => {
    if (disabled || trackWidth <= 0) return;
    const localRatio = Math.max(0, Math.min(1, x / trackWidth));
    const raw = min + localRatio * (max - min);
    const snapped = Math.round(raw / step) * step;
    onChange(Math.max(min, Math.min(max, snapped)));
  };

  return (
    <View style={styles.wrap}>
      <View
        style={styles.hitArea}
        onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => !disabled}
        onMoveShouldSetResponder={() => !disabled}
        onResponderGrant={(event) => updateFromX(event.nativeEvent.locationX)}
        onResponderMove={(event) => updateFromX(event.nativeEvent.locationX)}
        accessibilityRole="adjustable"
        accessibilityLabel="Download radius in kilometres"
        accessibilityValue={{ min, max, now: Math.round(clamped) }}
      >
        <View style={[styles.track, { backgroundColor: colors.border }]}>
          <View
            style={[
              styles.fill,
              {
                backgroundColor: disabled ? colors.border : colors.primary,
                width: `${ratio * 100}%`,
              },
            ]}
          />
        </View>
        <View
          style={[
            styles.thumb,
            {
              backgroundColor: disabled ? colors.border : colors.primary,
              borderColor: colors.surface,
              left: `${ratio * 100}%`,
            },
          ]}
        />
      </View>

      <View style={styles.scaleRow}>
        <Text
          style={[KIP_TYPOGRAPHY.caption, KIP_TABULAR_NUMS, { color: colors.textSecondary }]}
        >
          {min} km
        </Text>
        <Text
          style={[KIP_TYPOGRAPHY.caption, KIP_TABULAR_NUMS, { color: colors.textSecondary }]}
        >
          {Math.round((min + max) / 2)} km
        </Text>
        <Text
          style={[KIP_TYPOGRAPHY.caption, KIP_TABULAR_NUMS, { color: colors.textSecondary }]}
        >
          {max} km
        </Text>
      </View>
    </View>
  );
}

const THUMB_SIZE = 24;

const styles = StyleSheet.create({
  wrap: {
    gap: 2,
  },
  hitArea: {
    height: 40,
    justifyContent: 'center',
  },
  track: {
    height: 8,
    borderRadius: 6,
    overflow: 'hidden',
  },
  fill: {
    height: 8,
  },
  thumb: {
    position: 'absolute',
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    borderWidth: 3,
    marginLeft: -THUMB_SIZE / 2,
  },
  scaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
