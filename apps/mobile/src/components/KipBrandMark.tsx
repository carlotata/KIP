import React from 'react';
import { Image, View } from 'react-native';

const KIP_BRAND_ICON = require('../../assets/kip/favicon.png');

export interface KipBrandMarkProps {
  size?: number;
  backgroundColor?: string;
  color?: string;
  rounded?: boolean;
}

/**
 * Official KIP "Soft Tactile K-Arrow" brand mark (exact Variation B).
 * Used consistently across Guide chat, Map search pill, custom loader,
 * privacy shield, History, Onboarding, and app icons.
 */
export function KipBrandMark({
  size = 36,
  rounded = true,
}: KipBrandMarkProps) {
  const radius = rounded ? Math.round(size * 0.22) : 0;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: 'hidden',
      }}
    >
      <Image
        source={KIP_BRAND_ICON}
        style={{ width: size, height: size }}
        resizeMode="cover"
      />
    </View>
  );
}
