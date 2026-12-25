import React, { useEffect, useRef } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, Path, Polygon } from 'react-native-svg';
import type { MascotState } from '@kip/shared-types';
import { useKipTheme } from '../theme/ThemeProvider';

export interface KipMascotProps {
  state?: MascotState;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Original KIP pathfinder mascot rendered from crisp vector geometry.
 * Honors OS Reduce Motion by keeping all decorative motion strictly optional.
 */
export function KipMascot({ state = 'idle', size = 64, style }: KipMascotProps) {
  const { colors, reduceMotion } = useKipTheme();
  const pulseAnim = useRef(new Animated.Value(0)).current;

  const isAnimatedState =
    state === 'thinking' || state === 'syncing' || state === 'walking' || state === 'journey';

  useEffect(() => {
    if (reduceMotion || !isAnimatedState) {
      pulseAnim.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1100,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 1100,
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

  const compassColor = state === 'error' ? colors.danger : '#F0C987';
  const bodyColor = '#A6E8CF';
  const limbColor = '#7ECEB2';
  const inkColor = '#0F2128';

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
      <Svg viewBox="0 0 128 128" width={size} height={size}>
        {/* Curved trail-inspired tail */}
        <Path
          d="M92 78 C108 78, 112 62, 104 52"
          fill="none"
          stroke={limbColor}
          strokeWidth={10}
          strokeLinecap="round"
        />
        <Circle cx={104} cy={52} r={4.2} fill={compassColor} />

        {/* Short sturdy legs */}
        <Ellipse cx={50} cy={98} rx={9} ry={10} fill={limbColor} />
        <Ellipse cx={78} cy={98} rx={9} ry={10} fill={limbColor} />

        {/* Rounded friendly body */}
        <Circle cx={64} cy={64} r={34} fill={bodyColor} />

        {/* Subtle inner highlight for tactile depth */}
        <Path
          d="M42 46 A28 28 0 0 1 78 36"
          fill="none"
          stroke="rgba(255, 255, 255, 0.35)"
          strokeWidth={3.5}
          strokeLinecap="round"
        />

        {/* Compass-inspired forehead star */}
        <Polygon points="64,34 69,44 64,54 59,44" fill={compassColor} />
        <Polygon points="54,44 64,40 74,44 64,48" fill={compassColor} />
        <Circle cx={64} cy={44} r={2.5} fill={inkColor} />

        {/* Calm, attentive eyes */}
        <Circle cx={53} cy={62} r={4.5} fill={inkColor} />
        <Circle cx={75} cy={62} r={4.5} fill={inkColor} />
        <Circle cx={51.5} cy={60.5} r={1.5} fill="#F3F7F5" />
        <Circle cx={73.5} cy={60.5} r={1.5} fill="#F3F7F5" />

        {/* Expression */}
        {state === 'error' ? (
          <Path
            d="M58 76 Q64 71 70 76"
            fill="none"
            stroke={inkColor}
            strokeWidth={3}
            strokeLinecap="round"
          />
        ) : state === 'walking' || state === 'journey' ? (
          <Path
            d="M57 72 Q64 78.5 71 72"
            fill="none"
            stroke={inkColor}
            strokeWidth={3}
            strokeLinecap="round"
          />
        ) : (
          <Path
            d="M58 72 Q64 77 70 72"
            fill="none"
            stroke={inkColor}
            strokeWidth={3}
            strokeLinecap="round"
          />
        )}

        {/* Thinking / Syncing dots */}
        {(state === 'thinking' || state === 'syncing') && (
          <>
            <Circle cx={54} cy={21} r={3} fill="#F0C987" />
            <Circle cx={64} cy={17} r={3.5} fill={bodyColor} />
            <Circle cx={74} cy={21} r={3} fill="#F0C987" />
          </>
        )}

        {/* Arrival sparkles */}
        {state === 'arrival' && (
          <>
            <Polygon points="32,26 36,34 32,42 28,34" fill="#F0C987" />
            <Polygon points="96,26 100,34 96,42 92,34" fill="#F0C987" />
          </>
        )}
      </Svg>
    </Animated.View>
  );
}
