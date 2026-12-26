import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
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
      style={[
        styles.dockOuter,
        {
          backgroundColor: colors.background,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      <View
        style={[
          styles.navShell,
          {
            backgroundColor: colors.shell,
            borderColor: colors.border,
            borderBottomColor: colors.shellShadow,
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
                  borderBottomWidth: 3,
                  borderBottomColor: colors.primaryShadow,
                },
                { opacity: pressed ? 0.8 : 1 },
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
  return (
    <Tabs
      tabBar={(props) => <CartridgeTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Map' }} />
      <Tabs.Screen name="record" options={{ title: 'Timer' }} />
      <Tabs.Screen name="ai" options={{ title: 'Guide' }} />
      <Tabs.Screen name="profile" options={{ title: 'Packs & Setup' }} />
      <Tabs.Screen name="explore" options={{ href: null, title: 'Places' }} />
      <Tabs.Screen name="activities" options={{ href: null, title: 'History' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  dockOuter: {
    width: '100%',
    paddingTop: KIP_SPACING.xs,
    paddingHorizontal: 10,
  },
  navShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 5,
    borderRadius: 16,
    borderWidth: 1.5,
    borderBottomWidth: 3.5,
  },
  modeBtn: {
    flex: 1,
    minHeight: KIP_TOUCH_TARGET,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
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
