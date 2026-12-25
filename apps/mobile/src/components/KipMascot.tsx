import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Polygon } from 'react-native-svg';
import type { MascotState } from '@kip/shared-types';

interface KipMascotProps {
  state?: MascotState;
  size?: number;
}

/**
 * Original KIP mascot component rendered cleanly from vector geometry.
 * Respects reduced motion by keeping animations non-essential and decorative only.
 */
export function KipMascot({ state = 'idle', size = 64 }: KipMascotProps) {
  const compassColor = state === 'error' ? '#E87A7A' : '#F0C987';

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`KIP mascot, state: ${state}`}
      style={{ width: size, height: size }}
    >
      <Svg viewBox="0 0 128 128" width={size} height={size}>
        {/* Curved trail-inspired tail */}
        <Path
          d="M92 78 C108 78, 112 62, 104 52"
          fill="none"
          stroke="#7ECEB2"
          strokeWidth={10}
          strokeLinecap="round"
        />
        <Circle cx={104} cy={52} r={4} fill={compassColor} />

        {/* Short legs */}
        <Ellipse cx={50} cy={98} rx={9} ry={10} fill="#7ECEB2" />
        <Ellipse cx={78} cy={98} rx={9} ry={10} fill="#7ECEB2" />

        {/* Rounded friendly body */}
        <Circle cx={64} cy={64} r={34} fill="#A6E8CF" />

        {/* Compass-inspired forehead mark */}
        <Polygon points="64,34 69,44 64,54 59,44" fill={compassColor} />
        <Polygon points="54,44 64,40 74,44 64,48" fill={compassColor} />
        <Circle cx={64} cy={44} r={2.5} fill="#142B32" />

        {/* Calm, adventurous eyes */}
        <Circle cx={53} cy={62} r={4.5} fill="#142B32" />
        <Circle cx={75} cy={62} r={4.5} fill="#142B32" />
        <Circle cx={51.5} cy={60.5} r={1.5} fill="#F3F7F5" />
        <Circle cx={73.5} cy={60.5} r={1.5} fill="#F3F7F5" />

        {/* Expression */}
        {state === 'error' ? (
          <Path
            d="M58 76 Q64 71 70 76"
            fill="none"
            stroke="#142B32"
            strokeWidth={3}
            strokeLinecap="round"
          />
        ) : (
          <Path
            d="M58 72 Q64 77 70 72"
            fill="none"
            stroke="#142B32"
            strokeWidth={3}
            strokeLinecap="round"
          />
        )}

        {/* Thinking / Syncing / Arrival accents */}
        {(state === 'thinking' || state === 'syncing') && (
          <>
            <Circle cx={54} cy={22} r={3} fill="#F0C987" />
            <Circle cx={64} cy={18} r={3.5} fill="#A6E8CF" />
            <Circle cx={74} cy={22} r={3} fill="#F0C987" />
          </>
        )}
        {state === 'arrival' && (
          <>
            <Polygon points="32,26 36,34 32,42 28,34" fill="#F0C987" />
            <Polygon points="96,26 100,34 96,42 92,34" fill="#F0C987" />
          </>
        )}
      </Svg>
    </View>
  );
}
