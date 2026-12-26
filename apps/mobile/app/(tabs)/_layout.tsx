import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_BORDER_WIDTH, KIP_RADII, KIP_TOUCH_TARGET } from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import {
  ActivityIcon,
  CompassIcon,
  MapIcon,
  RecordIcon,
  SparkleAiIcon,
  UserIcon,
} from '../../src/components/KipIcons';

function triggerTabHaptic() {
  try {
    void Haptics.selectionAsync();
  } catch {
    // Gracefully ignore in unsupported simulator environments
  }
}

/**
 * Material 3 Expressive Navigation Bar Icon with Active Pill Indicator (56x32dp).
 */
function NavPillIcon({
  focused,
  children,
  badgeDotColor,
}: {
  focused: boolean;
  children: React.ReactNode;
  badgeDotColor?: string;
}) {
  const { colors } = useKipTheme();
  return (
    <View
      style={[
        styles.pillIndicator,
        focused
          ? {
              backgroundColor: colors.primaryContainer,
              borderColor: colors.border,
              borderWidth: KIP_BORDER_WIDTH,
            }
          : null,
      ]}
    >
      {children}
      {badgeDotColor ? (
        <View
          style={[
            styles.liveDot,
            {
              backgroundColor: badgeDotColor,
              borderColor: colors.surfaceContainerLow,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

export default function TabsLayout() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const isRecording = useKipStore((s) => s.activeActivity?.status === 'recording');

  const bottomPad = Math.max(insets.bottom, 10);
  const barHeight = 68 + bottomPad;

  return (
    <Tabs
      screenListeners={{
        tabPress: () => {
          triggerTabHaptic();
        },
      }}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: KIP_BORDER_WIDTH,
          borderTopColor: colors.border,
          height: barHeight,
          paddingBottom: bottomPad,
          paddingTop: 8,
          elevation: 8,
        },
        tabBarItemStyle: {
          minHeight: KIP_TOUCH_TARGET,
          paddingVertical: 2,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          letterSpacing: 0.2,
          marginTop: 4,
        },
        tabBarAllowFontScaling: true,
        tabBarActiveTintColor: colors.onSecondaryContainer,
        tabBarInactiveTintColor: colors.textSecondary,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Map',
          tabBarAccessibilityLabel: 'Map tab',
          tabBarIcon: ({ color, focused }) => (
            <NavPillIcon focused={focused}>
              <MapIcon color={color} size={22} filled={focused} />
            </NavPillIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Explore',
          tabBarAccessibilityLabel: 'Explore tab',
          tabBarIcon: ({ color, focused }) => (
            <NavPillIcon focused={focused}>
              <CompassIcon color={color} size={22} filled={focused} />
            </NavPillIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="record"
        options={{
          title: 'Record',
          tabBarAccessibilityLabel: isRecording
            ? 'Record tab, recording active'
            : 'Record tab',
          tabBarIcon: ({ color, focused }) => (
            <NavPillIcon
              focused={focused}
              badgeDotColor={isRecording ? colors.danger : undefined}
            >
              <RecordIcon color={color} size={22} filled={focused} />
            </NavPillIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="activities"
        options={{
          title: 'History',
          tabBarAccessibilityLabel: 'History tab',
          tabBarIcon: ({ color, focused }) => (
            <NavPillIcon focused={focused}>
              <ActivityIcon color={color} size={22} filled={focused} />
            </NavPillIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          title: 'KIP',
          tabBarAccessibilityLabel: 'KIP on-device AI tab',
          tabBarIcon: ({ color, focused }) => (
            <NavPillIcon focused={focused}>
              <SparkleAiIcon color={color} size={22} filled={focused} />
            </NavPillIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarAccessibilityLabel: 'Profile and offline settings tab',
          tabBarIcon: ({ color, focused }) => (
            <NavPillIcon focused={focused}>
              <UserIcon color={color} size={22} filled={focused} />
            </NavPillIcon>
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  pillIndicator: {
    width: 52,
    height: 30,
    borderRadius: KIP_RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    position: 'absolute',
    top: 3,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
});
