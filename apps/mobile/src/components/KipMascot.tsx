import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import type { MascotState } from '@kip/shared-types';
import { useKipTheme } from '../theme/ThemeProvider';

const SPRITE_ATLAS = require('../../assets/kip/kip-sprite-atlas.png');
const ATLAS_COLS = 4;
const ATLAS_ROWS = 2;

interface AtlasCell {
  col: number;
  row: number;
}

/**
 * 4x2 Sprite Atlas Map (2048x1024, 512x512 per cell):
 * Row 0: [0] idle, [1] welcome-wave, [2] walk-right, [3] walk-left
 * Row 1: [4] thinking, [5] journey-lean, [6] arrival-jump, [7] alert-tilt
 */
const STATE_SEQUENCES: Record<MascotState, readonly AtlasCell[]> = {
  idle: [{ col: 0, row: 0 }],
  walking: [
    { col: 2, row: 0 },
    { col: 1, row: 1 },
  ],
  journey: [
    { col: 2, row: 0 },
    { col: 1, row: 1 },
    { col: 3, row: 0 },
  ],
  thinking: [
    { col: 0, row: 1 },
    { col: 3, row: 1 },
  ],
  syncing: [
    { col: 0, row: 1 },
    { col: 1, row: 0 },
  ],
  arrival: [
    { col: 2, row: 1 },
    { col: 1, row: 0 },
  ],
  error: [{ col: 3, row: 1 }],
};

export interface KipMascotProps {
  state?: MascotState;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * True sprite-sheet KIP pathfinder mascot rendered from kip-sprite-atlas.png (4x2).
 * Supports multi-angle & reaction frame cycling while honoring OS Reduce Motion.
 */
export function KipMascot({ state = 'idle', size = 64, style }: KipMascotProps) {
  const { reduceMotion } = useKipTheme();
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const [frameIdx, setFrameIdx] = useState(0);

  const frames = STATE_SEQUENCES[state] ?? STATE_SEQUENCES.idle;
  const isAnimatedState = frames.length > 1;

  useEffect(() => {
    setFrameIdx(0);
    if (reduceMotion || !isAnimatedState) return;
    const interval = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % frames.length);
    }, 650);
    return () => clearInterval(interval);
  }, [frames.length, isAnimatedState, reduceMotion, state]);

  useEffect(() => {
    if (reduceMotion || !isAnimatedState) {
      pulseAnim.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 900,
          useNativeDriver: true,
        }),
      ]),
    );

    loop.start();
    return () => {
      loop.stop();
    };
  }, [isAnimatedState, pulseAnim, reduceMotion]);

  const translateY = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -2.5],
  });

  const cell = frames[frameIdx % frames.length] ?? { col: 0, row: 0 };

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`KIP mascot, state: ${state}`}
      style={[
        { width: size, height: size, transform: [{ translateY }] },
        style,
      ]}
    >
      <View style={[styles.viewport, { width: size, height: size }]}>
        <Image
          source={SPRITE_ATLAS}
          style={{
            width: size * ATLAS_COLS,
            height: size * ATLAS_ROWS,
            transform: [
              { translateX: -cell.col * size },
              { translateY: -cell.row * size },
            ],
          }}
          resizeMode="stretch"
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    overflow: 'hidden',
  },
});
