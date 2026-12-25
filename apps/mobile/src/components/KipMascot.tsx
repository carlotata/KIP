import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Image,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import type { MascotState } from '@kip/shared-types';
import { useKipTheme } from '../theme/ThemeProvider';

const MASCOT_SPRITES: Record<'idle' | 'walking' | 'thinking' | 'arrival', ImageSourcePropType> = {
  idle: require('../../assets/kip/kip-idle.png'),
  walking: require('../../assets/kip/kip-walking.png'),
  thinking: require('../../assets/kip/kip-thinking.png'),
  arrival: require('../../assets/kip/kip-arrival.png'),
};

function resolveSprite(state: MascotState): ImageSourcePropType {
  switch (state) {
    case 'walking':
    case 'journey':
      return MASCOT_SPRITES.walking;
    case 'thinking':
    case 'syncing':
      return MASCOT_SPRITES.thinking;
    case 'arrival':
      return MASCOT_SPRITES.arrival;
    case 'idle':
    case 'error':
    default:
      return MASCOT_SPRITES.idle;
  }
}

export interface KipMascotProps {
  state?: MascotState;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Remodeled 3D KIP pathfinder mascot with transparent-background expression sprites.
 * Honors OS Reduce Motion by keeping all decorative motion strictly optional.
 */
export function KipMascot({ state = 'idle', size = 64, style }: KipMascotProps) {
  const { reduceMotion } = useKipTheme();
  const pulseAnim = useRef(new Animated.Value(0)).current;

  const isAnimatedState =
    state === 'thinking' ||
    state === 'syncing' ||
    state === 'walking' ||
    state === 'journey' ||
    state === 'arrival';

  useEffect(() => {
    if (reduceMotion || !isAnimatedState) {
      pulseAnim.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 1000,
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
    outputRange: [0, -3],
  });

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
      <Image
        source={resolveSprite(state)}
        style={{ width: size, height: size }}
        resizeMode="contain"
      />
    </Animated.View>
  );
}
