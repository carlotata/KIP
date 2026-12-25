import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Network from 'expo-network';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KipThemeProvider, useKipTheme } from '../src/theme/ThemeProvider';
import { initializeKipDatabase } from '../src/database/client';
import { hydrateStoreFromDatabase } from '../src/database/repository';
import { useKipStore } from '../src/store/useKipStore';

function RootNavigator() {
  const { colors, isDark } = useKipTheme();
  const setOfflineStatus = useKipStore((s) => s.setOfflineStatus);
  const hydrateFromDisk = useKipStore((s) => s.hydrateFromDisk);

  useEffect(() => {
    void initializeKipDatabase()
      .then(() => hydrateStoreFromDatabase())
      .then((hydrated) => {
        if (hydrated) {
          hydrateFromDisk(hydrated);
        }
      })
      .catch(() => {
        // Handled gracefully in UI; local store remains responsive
      });

    const syncNet = async () => {
      try {
        const state = await Network.getNetworkStateAsync();
        setOfflineStatus(!(state.isConnected && state.isInternetReachable !== false));
      } catch {
        setOfflineStatus(true);
      }
    };
    void syncNet();
    const sub = Network.addNetworkStateListener((state) => {
      setOfflineStatus(!(state.isConnected && state.isInternetReachable !== false));
    });
    return () => sub.remove();
  }, [setOfflineStatus]);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'default',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="onboarding"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            gestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="auth"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            gestureEnabled: true,
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <KipThemeProvider>
        <RootNavigator />
      </KipThemeProvider>
    </SafeAreaProvider>
  );
}
