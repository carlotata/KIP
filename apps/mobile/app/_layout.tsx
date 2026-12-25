import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KipThemeProvider, useKipTheme } from '../src/theme/ThemeProvider';
import { initializeKipDatabase } from '../src/database/client';
import { hydrateStoreFromDatabase } from '../src/database/repository';
import { useKipStore } from '../src/store/useKipStore';

function RootNavigator() {
  const { colors, isDark } = useKipTheme();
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
  }, [hydrateFromDisk]);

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
