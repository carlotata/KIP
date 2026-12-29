import React, { useCallback, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Tabs, useRouter, useSegments } from 'expo-router';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_FONTS, KIP_HAIRLINE, KIP_RADII, KIP_SPACING, KIP_TOUCH_TARGET } from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import {
  MapIcon,
  RecordIcon,
  SparkleAiIcon,
  UserIcon,
} from '../../src/components/KipIcons';

const PRIMARY_TABS = ['index', 'record', 'ai', 'profile'] as const;
type PrimaryTabName = (typeof PRIMARY_TABS)[number];

const TAB_ROUTES: Record<PrimaryTabName, '/(tabs)' | '/(tabs)/record' | '/(tabs)/ai' | '/(tabs)/profile'> = {
  index: '/(tabs)',
  record: '/(tabs)/record',
  ai: '/(tabs)/ai',
  profile: '/(tabs)/profile',
};

const SWIPE_MIN_X = 12;
/** Distance in px from the right edge that starts a swipe on the Map tab. */
const MAP_EDGE_ZONE = 24;
/** Slide duration shared by the finger release animation and the tab transition. */
const SWIPE_DURATION = 240;
const SWIPE_EASING = Easing.out(Easing.cubic);

/**
 * Matches the landing page's physical handheld mode switcher (MAP / TIMER / AI / PACKS)
 * with zero floating overlap so mobile screens never clip behind the bottom bar.
 */
const TAB_LABELS: Record<PrimaryTabName, string> = {
  index: 'Map',
  record: 'Record',
  ai: 'Guide',
  profile: 'Packs',
};

function triggerTabHaptic() {
  try {
    void Haptics.selectionAsync();
  } catch {
    // Gracefully ignore in unsupported simulator environments
  }
}

function CartridgeTabBar({ state, navigation }: BottomTabBarProps) {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const isRecording = useKipStore((s) => s.activeActivity?.status === 'recording');

  const visibleRoutes = state.routes.filter((r) =>
    (PRIMARY_TABS as readonly string[]).includes(r.name),
  );
  const activeRouteName = state.routes[state.index]?.name;

  const renderIcon = (name: PrimaryTabName, color: string) => {
    switch (name) {
      case 'index':
        return <MapIcon color={color} size={18} strokeWidth={2.1} />;
      case 'record':
        return <RecordIcon color={color} size={18} strokeWidth={2.1} />;
      case 'ai':
        return <SparkleAiIcon color={color} size={18} strokeWidth={2.1} />;
      case 'profile':
        return <UserIcon color={color} size={18} strokeWidth={2.1} />;
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.dockOverlay,
        { paddingBottom: Math.max(insets.bottom, 10) },
      ]}
    >
      <View
        style={[
          styles.navPill,
          {
            backgroundColor: colors.shell,
            borderColor: colors.border,
            shadowColor: '#000000',
          },
        ]}
      >
        {visibleRoutes.map((route) => {
          const name = route.name as PrimaryTabName;
          const focused = activeRouteName === route.name;
          const fg = focused ? colors.onPrimary : colors.textSecondary;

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
              style={({ pressed }) => [
                styles.modeBtn,
                focused && {
                  backgroundColor: colors.primary,
                },
                { opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <View style={styles.iconWrap}>
                {renderIcon(name, fg)}
                {name === 'record' && isRecording ? (
                  <View
                    style={[
                      styles.liveDot,
                      { backgroundColor: focused ? colors.onPrimary : colors.accent },
                    ]}
                  />
                ) : null}
              </View>
              <Text
                style={[
                  styles.modeLabel,
                  {
                    color: fg,
                    fontFamily: focused ? KIP_FONTS.bodyBold : KIP_FONTS.bodySemi,
                  },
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
  const { colors } = useKipTheme();
  const router = useRouter();
  const segments = useSegments();
  const { width } = useWindowDimensions();
  // Horizontal drag offset applied to the active scene while the finger moves.
  const swipeX = useRef(new Animated.Value(0)).current;
  const widthRef = useRef(width);
  widthRef.current = width;

  const segmentTab = (segments as string[])[1];
  const currentTab: PrimaryTabName =
    segmentTab && (PRIMARY_TABS as readonly string[]).includes(segmentTab)
      ? (segmentTab as PrimaryTabName)
      : 'index';
  const currentTabRef = useRef<PrimaryTabName>(currentTab);
  currentTabRef.current = currentTab;

  // swipeX is moved from JS gesture events, so every animation on it stays JS driven.
  const springBack = useCallback(() => {
    Animated.spring(swipeX, {
      toValue: 0,
      tension: 320,
      friction: 24,
      useNativeDriver: false,
    }).start();
  }, [swipeX]);

  // Swipe left/right to move to the next or previous page, like a pager.
  // The Map tab keeps horizontal panning; a swipe there starts at the right edge.
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_evt, gesture) => {
          if (Math.abs(gesture.dx) < SWIPE_MIN_X) return false;
          if (Math.abs(gesture.dx) < Math.abs(gesture.dy) * 1.4) return false;
          const idx = PRIMARY_TABS.indexOf(currentTabRef.current);
          const goesNext = gesture.dx < 0;
          if (goesNext && idx >= PRIMARY_TABS.length - 1) return false;
          if (!goesNext && idx <= 0) return false;

          if (currentTabRef.current === 'index') {
            // Only from the right edge and only toward the Timer page, so the
            // map can still be dragged freely in every direction.
            if (!goesNext) return false;
            const pageX = _evt.nativeEvent.pageX;
            if (pageX < widthRef.current - MAP_EDGE_ZONE) return false;
          }
          return true;
        },
        onPanResponderMove: (_evt, gesture) => {
          // Follow the finger 1:1, like a pager. Clamp to one page width.
          const max = widthRef.current;
          swipeX.setValue(Math.max(-max, Math.min(max, gesture.dx)));
        },
        onPanResponderRelease: (_evt, gesture) => {
          const distance = Math.abs(gesture.dx);
          const fast = Math.abs(gesture.vx) > 0.45;
          const threshold = Math.min(72, widthRef.current * 0.16);
          if (distance > threshold || (fast && distance > 24)) {
            const idx = PRIMARY_TABS.indexOf(currentTabRef.current);
            const nextIdx = gesture.dx < 0 ? idx + 1 : idx - 1;
            const nextTab = PRIMARY_TABS[nextIdx];
            if (nextTab) {
              // Keep swipeX where the finger left it. It eases to 0 while the new tab
              // slides in from the side, so both pages move as one sheet.
              Animated.timing(swipeX, {
                toValue: 0,
                duration: SWIPE_DURATION,
                easing: SWIPE_EASING,
                useNativeDriver: false,
              }).start();
              void Haptics.selectionAsync().catch(() => {});
              router.navigate(TAB_ROUTES[nextTab]);
              return;
            }
          }
          springBack();
        },
        onPanResponderTerminate: springBack,
        onPanResponderTerminationRequest: () => false,
      }),
    [router, springBack, swipeX],
  );

  // Tap and swipe both slide the whole page. The tab bar stays fixed.
  const sceneStyleInterpolator = useCallback(
    ({ current }: { current: { progress: Animated.Value } }) => ({
      sceneStyle: {
        transform: [
          {
            translateX: Animated.add(
              current.progress.interpolate({
                inputRange: [-1, 0, 1],
                outputRange: [-width, 0, width],
              }),
              swipeX,
            ),
          },
        ],
      },
    }),
    [swipeX, width],
  );

  return (
    <View
      style={[styles.tabsRoot, { backgroundColor: colors.background }]}
      {...panResponder.panHandlers}
    >
      <Tabs
        tabBar={(props) => <CartridgeTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          animation: 'shift',
          transitionSpec: {
            animation: 'timing',
            config: {
              duration: SWIPE_DURATION,
              easing: SWIPE_EASING,
            },
          },
          sceneStyleInterpolator,
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Map' }} />
        <Tabs.Screen name="record" options={{ title: 'Timer' }} />
        <Tabs.Screen name="ai" options={{ title: 'Guide' }} />
        <Tabs.Screen name="profile" options={{ title: 'Packs & Setup' }} />
        <Tabs.Screen name="activities" options={{ href: null, title: 'History' }} />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  tabsRoot: {
    flex: 1,
    overflow: 'hidden',
  },
  dockOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingTop: 6,
    zIndex: 50,
    elevation: 20,
  },
  navPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
    borderRadius: 28,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 8,
  },
  modeBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 4,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    position: 'absolute',
    top: -3,
    right: -4,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  modeLabel: {
    fontSize: 12,
    letterSpacing: -0.1,
  },
});
