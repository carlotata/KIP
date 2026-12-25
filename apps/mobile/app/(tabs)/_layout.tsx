import React from 'react';
import { Tabs } from 'expo-router';
import { useKipTheme } from '../../src/theme/ThemeProvider';

export default function TabsLayout() {
  const { colors } = useKipTheme();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
        tabBarActiveTintColor: colors.secondary,
        tabBarInactiveTintColor: colors.textMuted,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Map', headerTitle: 'KIP Map' }} />
      <Tabs.Screen name="explore" options={{ title: 'Explore', headerTitle: 'Explore Places' }} />
      <Tabs.Screen name="record" options={{ title: 'Record', headerTitle: 'Record Activity' }} />
      <Tabs.Screen name="activities" options={{ title: 'Activities', headerTitle: 'Activities' }} />
      <Tabs.Screen name="ai" options={{ title: 'KIP AI', headerTitle: 'KIP Companion' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', headerTitle: 'Profile & Offline' }} />
    </Tabs>
  );
}
