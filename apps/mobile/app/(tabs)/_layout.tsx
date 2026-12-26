import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_BORDER_WIDTH, KIP_RADII, KIP_SPRING, KIP_TOUCH_TARGET } from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import {
  MapIcon,
  RecordIcon,
  SparkleAiIcon,
  UserIcon,
} from '../../src/components/KipIcons';

const PRIMARY_TABS = ['index', 'record', 'ai', 'profile'] as const;
type PrimaryTabName = (typeof PRIMARY_TABS)[number];

const TAB_LABELS: Record<PrimaryTabName, string> = {
  index: 'Map',
  record: 'Record',
  ai: 'KIP',
  profile: 'Profile',
};

function triggerTabHaptic() {
  try {
    void Haptics.selectionAsync();
  } catch {
    // Gracefully ignore in unsupported simulator environments
  }
}

/**
 * Floating Liquid-Glass 4-Tab Navigation Dock with Spring-Animated Slider Pill.
 */
function LiquidGlassTabBar({ state, navigation }: BottomTabBarProps) {
  const { colors, isDark, floatingShadow } = useKipTheme();
  const insets = useSafeAreaInsets();
  const isRecording = useKipStore((s) => s.activeActivity?.status === 'recording');
  const [barWidth, setBarWidth] = useState(0);

  const visibleRoutes = state.routes.filter((r) =>
    (PRIMARY_TABS as readonly string[]).includes(r.name),
  );
  const activeRouteName = state.routes[state.index]?.name;
  const activeVisibleIdx = Math.max(
    0,
    visibleRoutes.findIndex((r) => r.name === activeRouteName),
  );

  const sliderX = useRef(new Animated.Value(0)).current;
  const innerWidth = Math.max(0, barWidth - 12);
  const slotWidth = visibleRoutes.length > 0 ? innerWidth / visibleRoutes.length : 0;

  useEffect(() => {
    if (slotWidth <= 0) return;
    Animated.spring(sliderX, {
      toValue: activeVisibleIdx * slotWidth,
      ...KIP_SPRING.pressOut,
    }).start();
  }, [activeVisibleIdx, slotWidth, sliderX]);

  const renderIcon = (name: PrimaryTabName, color: string, focused: boolean) => {
    switch (name) {
      case 'index':
        return <MapIcon color={color} size={20} filled={focused} />;
      case 'record':
        return <RecordIcon color={color} size={20} filled={focused} />;
      case 'ai':
        return <SparkleAiIcon color={color} size={20} filled={focused} />;
      case 'profile':
        return <UserIcon color={color} size={20} filled={focused} />;
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.dockWrap,
        { paddingBottom: Math.max(insets.bottom, 12) },
      ]}
    >
      <View
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
        style={[
          styles.glassDock,
          {
            backgroundColor: isDark
              ? 'rgba(20, 29, 25, 0.88)'
              : 'rgba(247, 249, 244, 0.90)',
            borderColor: isDark
              ? 'rgba(180, 204, 192, 0.22)'
              : 'rgba(19, 28, 24, 0.14)',
          },
          floatingShadow,
        ]}
      >
        {/* Sliding Liquid-Glass Active Pill */}
        {slotWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sliderPill,
              {
                width: slotWidth,
                backgroundColor: colors.primaryContainer,
                borderColor: colors.border,
                transform: [{ translateX: sliderX }],
              },
            ]}
          />
        ) : null}

        {visibleRoutes.map((route) => {
          const name = route.name as PrimaryTabName;
          const focused = activeRouteName === route.name;
          const tint = focused ? colors.onPrimaryContainer : colors.textSecondary;

          return (
            <Pressable
              key={route.key}
              onPress={() => {
                triggerTabHaptic();
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigation.navigate(route.name);
                }
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={`${TAB_LABELS[name]} tab`}
              style={styles.tabSlot}
            >
              <View style={styles.iconWrap}>
                {renderIcon(name, tint, focused)}
                {name === 'record' && isRecording ? (
                  <View
                    style={[
                      styles.liveDot,
                      {
                        backgroundColor: colors.danger,
                        borderColor: colors.surface,
                      },
                    ]}
                  />
                ) : null}
              </View>
              <Text
                style={[
                  styles.tabLabel,
                  { color: tint, fontWeight: focused ? '800' : '600' },
                ]}
                numberOfLines={1}
              >
                {TAB_LABELS[name]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <LiquidGlassTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Map' }} />
      <Tabs.Screen name="record" options={{ title: 'Record' }} />
      <Tabs.Screen name="ai" options={{ title: 'KIP' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      {/* Secondary screens accessible directly from Map & Record without cluttering the 4-tab bar */}
      <Tabs.Screen name="explore" options={{ href: null, title: 'Places' }} />
      <Tabs.Screen name="activities" options={{ href: null, title: 'History' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  dockWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 0,
    alignItems: 'center',
  },
  glassDock: {
    width: '100%',
    maxWidth: 420,
    height: 64,
    borderRadius: KIP_RADII.pill,
    borderWidth: KIP_BORDER_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 6,
  },
  sliderPill: {
    position: 'absolute',
    left: 6,
    top: 6,
    bottom: 6,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
  },
  tabSlot: {
    flex: 1,
    minHeight: KIP_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    zIndex: 2,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    position: 'absolute',
    top: -2,
    right: -6,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  tabLabel: {
    fontSize: 11,
    letterSpacing: 0.2,
  },
});
