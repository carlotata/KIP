import React from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  ActivityIcon,
  CompassIcon,
  MapIcon,
  RecordIcon,
  SparkleAiIcon,
  UserIcon,
} from '../../src/components/KipIcons';

function TabIconWrap({ focused, children }: { focused: boolean; children: React.ReactNode }) {
  return (
    <View
      style={{
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: focused ? 'rgba(166, 232, 207, 0.14)' : 'transparent',
      }}
    >
      {children}
    </View>
  );
}

export default function TabsLayout() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '700', fontSize: 18 },
        headerShadowVisible: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
        tabBarActiveTintColor: colors.secondary,
        tabBarInactiveTintColor: colors.textMuted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Map',
          headerShown: false,
          tabBarIcon: ({ color, focused }) => (
            <TabIconWrap focused={focused}>
              <MapIcon color={color} size={20} />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Explore',
          headerTitle: 'Explore Places',
          tabBarIcon: ({ color, focused }) => (
            <TabIconWrap focused={focused}>
              <CompassIcon color={color} size={20} />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="record"
        options={{
          title: 'Record',
          headerTitle: 'Record Journey',
          tabBarIcon: ({ color, focused }) => (
            <TabIconWrap focused={focused}>
              <RecordIcon color={color} size={20} />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="activities"
        options={{
          title: 'History',
          headerTitle: 'Activity History',
          tabBarIcon: ({ color, focused }) => (
            <TabIconWrap focused={focused}>
              <ActivityIcon color={color} size={20} />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          title: 'KIP AI',
          headerShown: false,
          tabBarIcon: ({ color, focused }) => (
            <TabIconWrap focused={focused}>
              <SparkleAiIcon color={color} size={20} />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          headerTitle: 'Profile & Offline',
          tabBarIcon: ({ color, focused }) => (
            <TabIconWrap focused={focused}>
              <UserIcon color={color} size={20} />
            </TabIconWrap>
          ),
        }}
      />
    </Tabs>
  );
}
