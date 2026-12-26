import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse, G, Path } from 'react-native-svg';
import { useKipTheme } from '../theme/ThemeProvider';

/**
 * Subtle topographic contour map backdrop matching apps/web/styles.css.
 * Pure pointer-events-none vector layer rendered behind screen content.
 */
export function KipTopoBackdrop() {
  const { colors, isDark } = useKipTheme();
  const strokeColor = isDark ? '#7EE2BA' : '#0B6E4F';
  const strokeOpacity = isDark ? 0.065 : 0.075;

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
          strokeWidth={1.25}
        >
          <Path d="M-40 80 C 60 20, 140 160, 240 100 S 380 40, 460 110" />
          <Path d="M-40 140 C 70 70, 160 210, 260 145 S 390 95, 460 165" />
          <Path d="M-40 215 C 85 150, 150 280, 270 220 S 380 175, 460 235" />
          <Path d="M-40 300 C 90 245, 175 360, 285 295 S 390 250, 460 315" />
          <Path d="M-40 375 C 80 330, 180 425, 295 365 S 400 325, 460 390" />
          <Ellipse cx="115" cy="115" rx="54" ry="32" transform="rotate(-18 115 115)" />
          <Ellipse cx="115" cy="115" rx="26" ry="14" transform="rotate(-18 115 115)" />
          <Ellipse cx="325" cy="295" rx="62" ry="34" transform="rotate(14 325 295)" />
          <Ellipse cx="325" cy="295" rx="30" ry="15" transform="rotate(14 325 295)" />

          <Path d="M-40 500 C 60 440, 140 580, 240 520 S 380 460, 460 530" />
          <Path d="M-40 560 C 70 490, 160 630, 260 565 S 390 515, 460 585" />
          <Path d="M-40 635 C 85 570, 150 700, 270 640 S 380 595, 460 655" />
          <Path d="M-40 720 C 90 665, 175 780, 285 715 S 390 670, 460 735" />
          <Path d="M-40 795 C 80 750, 180 845, 295 785 S 400 745, 460 810" />
          <Ellipse cx="115" cy="535" rx="54" ry="32" transform="rotate(-18 115 535)" />
          <Ellipse cx="325" cy="715" rx="62" ry="34" transform="rotate(14 325 715)" />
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
