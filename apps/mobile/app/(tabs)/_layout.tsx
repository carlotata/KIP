import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_HAIRLINE, KIP_TOUCH_TARGET } from '../../src/theme/tokens';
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

export default function TabsLayout() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const isRecording = useKipStore((s) => s.activeActivity?.status === 'recording');

  const bottomPad = Math.max(insets.bottom, 8);
  const barHeight = 54 + bottomPad;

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
          backgroundColor: colors.chromeOverlay,
          borderTopColor: colors.separator,
          borderTopWidth: KIP_HAIRLINE,
          height: barHeight,
          paddingBottom: bottomPad,
          paddingTop: 6,
          elevation: 0,
        },
        tabBarItemStyle: {
          minHeight: KIP_TOUCH_TARGET,
          paddingVertical: 1,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          letterSpacing: 0.1,
          marginTop: 2,
        },
        tabBarAllowFontScaling: true,
        tabBarActiveTintColor: colors.tint,
        tabBarInactiveTintColor: colors.textSecondary,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Map',
          tabBarAccessibilityLabel: 'Map tab',
          tabBarIcon: ({ color, focused }) => (
            <MapIcon color={color} size={22} filled={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Explore',
          tabBarAccessibilityLabel: 'Explore tab',
          tabBarIcon: ({ color, focused }) => (
            <CompassIcon color={color} size={22} filled={focused} />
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
            <View style={styles.iconSlot}>
              <RecordIcon color={color} size={22} filled={focused} />
              {isRecording ? (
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
          ),
        }}
      />
      <Tabs.Screen
        name="activities"
        options={{
          title: 'History',
          tabBarAccessibilityLabel: 'History tab',
          tabBarIcon: ({ color, focused }) => (
            <ActivityIcon color={color} size={22} filled={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          title: 'KIP',
          tabBarAccessibilityLabel: 'KIP on-device AI tab',
          tabBarIcon: ({ color, focused }) => (
            <SparkleAiIcon color={color} size={22} filled={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarAccessibilityLabel: 'Profile and offline settings tab',
          tabBarIcon: ({ color, focused }) => (
            <UserIcon color={color} size={22} filled={focused} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: 24,
  },
  liveDot: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
});
