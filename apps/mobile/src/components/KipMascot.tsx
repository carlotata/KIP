import React, { useEffect, useRef } from 'react';
import { Animated, View, StyleSheet } from 'react-native';
import type { MascotState } from '@kip/shared-types';
import { useKipTheme } from '../theme/ThemeProvider';
import { KipBrandMark } from './KipBrandMark';

interface KipMascotProps {
  state: MascotState;
  size?: number;
}

/**
 * Branded KIP K-Arrow emblem (replaces the legacy cartoon character mascot).
 * Gently pulses during thinking/walking states and stays crisp at every size.
 */
export function KipMascot({ state, size = 48 }: KipMascotProps) {
  const { colors, reduceMotion } = useKipTheme();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduceMotion || (state !== 'thinking' && state !== 'walking')) {
      pulse.setValue(1);
      return;
    }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.92,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse, reduceMotion, state]);

  return (
    <Animated.View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          transform: [{ scale: pulse }],
        },
      ]}
    >
      <KipBrandMark
        size={size}
        backgroundColor={colors.primary}
        color={colors.onPrimary}
        rounded
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
