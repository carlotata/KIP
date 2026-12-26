import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse, G, Path } from 'react-native-svg';
import { useKipTheme } from '../theme/ThemeProvider';

/**
 * Clean warm trail-paper backdrop matching apps/web/styles.css (#eef1ea)
 * with subtle road-style guide lines instead of busy topo ellipses.
 */
export function KipTopoBackdrop() {
  const { isDark } = useKipTheme();
  const strokeColor = isDark ? '#7EE2BA' : '#0B6E4F';
  const strokeOpacity = isDark ? 0.04 : 0.045;

  return (
    <View style={styles.wrap} pointerEvents="none" accessible={false}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 420 840"
        preserveAspectRatio="xMidYMid slice"
      >
        <G
          fill="none"
          stroke={strokeColor}
          strokeOpacity={strokeOpacity}
          strokeWidth={1.5}
        >
          <Path d="M-20 120 Q 140 90, 260 180 T 440 140" />
          <Path d="M-20 420 Q 180 370, 290 470 T 440 430" />
          <Path d="M-20 700 Q 150 660, 280 740 T 440 710" />
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
});
