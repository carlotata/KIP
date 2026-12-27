import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { MascotState } from '@kip/shared-types';

const SPRITE_ATLAS = require('../../assets/kip/kip-sprite-atlas.png');

/** Matches assets/kip/sprite-manifest.json (8 x 5 grid of 128 px frames). */
const ATLAS_COLS = 8;
const ATLAS_ROWS = 5;

const STATE_FRAMES: Record<MascotState, { start: number; count: number; fps: number }> = {
  idle: { start: 0, count: 6, fps: 8 },
  walking: { start: 6, count: 6, fps: 8 },
  journey: { start: 12, count: 6, fps: 8 },
  arrival: { start: 18, count: 6, fps: 8 },
  thinking: { start: 24, count: 6, fps: 8 },
  syncing: { start: 30, count: 6, fps: 8 },
  error: { start: 36, count: 4, fps: 8 },
};

export interface KipSpriteProps {
  state?: MascotState;
  size?: number;
  /** Draws a soft cartridge frame behind the sprite. */
  framed?: boolean;
  backgroundColor?: string;
  borderColor?: string;
}

/**
 * Animated 2D sprite cut from the KIP sprite atlas. Used by the Guide chat so
 * the mascot stays in one visual language on every state (idle / thinking).
 */
export function KipSprite({
  state = 'idle',
  size = 40,
  framed = false,
  backgroundColor,
  borderColor,
}: KipSpriteProps) {
  const spec = STATE_FRAMES[state] ?? STATE_FRAMES.idle;
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    setOffset(0);
    const id = setInterval(() => {
      setOffset((prev) => (prev + 1) % spec.count);
    }, Math.max(60, Math.round(1000 / spec.fps)));
    return () => clearInterval(id);
  }, [spec.count, spec.fps, state]);

  const frame = spec.start + offset;
  const col = frame % ATLAS_COLS;
  const row = Math.min(ATLAS_ROWS - 1, Math.floor(frame / ATLAS_COLS));

  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: framed ? size * 0.28 : size / 2,
          backgroundColor: framed ? backgroundColor : 'transparent',
          borderWidth: framed ? 1 : 0,
          borderColor: framed ? borderColor : 'transparent',
        },
      ]}
      accessible={false}
    >
      <Image
        source={SPRITE_ATLAS}
        resizeMode="stretch"
        style={{
          width: size * ATLAS_COLS,
          height: size * ATLAS_ROWS,
          transform: [{ translateX: -col * size }, { translateY: -row * size }],
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
});
