import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKipTheme } from '../theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING } from '../theme/tokens';
import { KipBrandMark } from './KipBrandMark';

/**
 * True startup skeleton loader matching the exact KIP Map screen containers:
 * floating search pill, POI chips row, right-side map FABs, and docked 4-tab nav shell.
 */
export function KipAppSkeleton() {
  const { colors, reduceMotion } = useKipTheme();
  const insets = useSafeAreaInsets();
  const pulse = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    if (reduceMotion) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 680,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.55,
          duration: 680,
          useNativeDriver: true,
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse, reduceMotion]);

  const bone = colors.surfaceContainerHigh;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Map canvas skeleton area */}
      <View style={styles.mapArea}>
        {/* Top floating search pill + POI chips */}
        <View
          style={[
            styles.topChrome,
            { paddingTop: Math.max(insets.top + KIP_SPACING.sm, KIP_SPACING.lg) },
          ]}
        >
          <View
            style={[
              styles.searchPill,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Animated.View style={{ opacity: pulse }}>
              <KipBrandMark
                size={30}
                backgroundColor={colors.primary}
                color={colors.onPrimary}
                rounded
              />
            </Animated.View>
            <Animated.View
              style={[styles.searchTextBone, { backgroundColor: bone, opacity: pulse }]}
            />
          </View>

          <View style={styles.chipsRow}>
            {[68, 84, 62, 72].map((w, idx) => (
              <Animated.View
                key={idx}
                style={[
                  styles.chipBone,
                  {
                    width: w,
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    opacity: pulse,
                  },
                ]}
              />
            ))}
          </View>
        </View>

        {/* Right-side floating map FABs */}
        <View style={styles.fabColumn}>
          {[0, 1, 2].map((idx) => (
            <Animated.View
              key={idx}
              style={[
                styles.fabBone,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pulse,
                },
              ]}
            />
          ))}
        </View>
      </View>

      {/* Floating rounded tab pill (matches the real overlay tab bar) */}
      <View
        style={[
          styles.dockOverlay,
          { paddingBottom: Math.max(insets.bottom, 10) },
        ]}
      >
        <View
          style={[
            styles.navPill,
            { backgroundColor: colors.shell, borderColor: colors.border },
          ]}
        >
          {[0, 1, 2, 3].map((idx) => (
            <Animated.View
              key={idx}
              style={[
                styles.tabBone,
                {
                  backgroundColor: idx === 0 ? colors.primaryContainer : bone,
                  opacity: pulse,
                },
              ]}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  mapArea: {
    flex: 1,
    position: 'relative',
  },
  topChrome: {
    paddingHorizontal: KIP_SPACING.lg,
    gap: KIP_SPACING.sm,
  },
  searchPill: {
    height: 52,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: KIP_SPACING.md,
    gap: KIP_SPACING.md,
  },
  avatarBone: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  searchTextBone: {
    height: 14,
    flex: 0.65,
    borderRadius: KIP_RADII.sm,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: KIP_SPACING.sm,
  },
  chipBone: {
    height: 32,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
  },
  fabColumn: {
    position: 'absolute',
    right: KIP_SPACING.lg,
    bottom: KIP_SPACING.lg,
    gap: KIP_SPACING.sm,
  },
  fabBone: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
  },
  dockOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  navPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
    borderRadius: 28,
    borderWidth: 1,
  },
  tabBone: {
    flex: 1,
    height: 44,
    borderRadius: 11,
  },
});
