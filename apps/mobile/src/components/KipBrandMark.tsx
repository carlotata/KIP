import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

export interface KipBrandMarkProps {
  size?: number;
  backgroundColor?: string;
  color?: string;
  rounded?: boolean;
}

/**
 * Official KIP "Soft Tactile K-Arrow" vector brand mark (Variation B).
 * Crisp at every pixel size from 16px favicon to 512px splash.
 */
export function KipBrandMark({
  size = 36,
  backgroundColor = '#0B6E4F',
  color = '#FFFFFF',
  rounded = true,
}: KipBrandMarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 128 128" fill="none">
      {backgroundColor !== 'transparent' ? (
        <Rect
          width={128}
          height={128}
          rx={rounded ? 28 : 0}
          fill={backgroundColor}
        />
      ) : null}
      {/* Left vertical stem */}
      <Path
        d="M34 28C34 25.7909 35.7909 24 38 24H46C48.2091 24 50 25.7909 50 28V66L34 82V28Z"
        fill={color}
      />
      {/* Slashing SW-to-NE double-ended compass arrow */}
      <Path
        d="M95.5 29.5C96.6 29.5 97.5 30.4 97.5 31.5V52.5C97.5 54.4 95.2 55.4 93.8 54L87.2 47.4L47.4 87.2L54 93.8C55.4 95.2 54.4 97.5 52.5 97.5H31.5C30.4 97.5 29.5 96.6 29.5 95.5V74.5C29.5 72.6 31.8 71.6 33.2 73L39.8 79.6L79.6 39.8L73 33.2C71.6 31.8 72.6 29.5 74.5 29.5H95.5Z"
        fill={color}
      />
      {/* Lower-right K leg */}
      <Path
        d="M66.8 68.2L77.8 57.2L96.8 89.2C98.2 91.6 96.5 94.6 93.7 94.6H84.4C82.4 94.6 80.5 93.5 79.5 91.8L66.8 68.2Z"
        fill={color}
      />
    </Svg>
  );
}
