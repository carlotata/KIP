import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Network from 'expo-network';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KipThemeProvider, useKipTheme } from '../src/theme/ThemeProvider';
import { initializeKipDatabase } from '../src/database/client';
import { hydrateStoreFromDatabase } from '../src/database/repository';
import { useKipStore } from '../src/store/useKipStore';
import { configureNotificationChannels } from '../src/services/notifications';

function RootNavigator() {
  const { colors, isDark } = useKipTheme();
  const hydrateFromDisk = useKipStore((s) => s.hydrateFromDisk);
  const setIsOffline = useKipStore((s) => s.setIsOffline);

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

    void configureNotificationChannels().catch(() => {});

    void Network.getNetworkStateAsync()
      .then((state) => {
        const online = Boolean(state.isConnected && state.isInternetReachable !== false);
        setIsOffline(!online);
      })
      .catch(() => {});

    const sub = Network.addNetworkStateListener?.((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsOffline(!online);
    });

    return () => {
      sub?.remove?.();
    };
  }, [hydrateFromDisk, setIsOffline]);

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
