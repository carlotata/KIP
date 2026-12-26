import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Network from 'expo-network';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KipThemeProvider, useKipTheme } from '../src/theme/ThemeProvider';
import { initializeKipDatabase } from '../src/database/client';
import { hydrateStoreFromDatabase } from '../src/database/repository';
import { hasAnyDownloadedOfflineMap } from '../src/features/offline-regions/localRadiusPack';
import { recoverPendingMapPack } from '../src/features/offline-regions/pendingPack';
import { useDownloadJob } from '../src/features/offline-regions/downloadJob';
import { useKipStore } from '../src/store/useKipStore';
import { configureNotificationChannels } from '../src/services/notifications';

function RootNavigator() {
  const { colors } = useKipTheme();
  const router = useRouter();
  const segments = useSegments();

  const hydrated = useKipStore((s) => s.hydrated);
  const onboardingCompleted = useKipStore((s) => s.onboardingCompleted);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const hydrateFromDisk = useKipStore((s) => s.hydrateFromDisk);
  const markHydrated = useKipStore((s) => s.markHydrated);
  const setIsOffline = useKipStore((s) => s.setIsOffline);

  useEffect(() => {
    void initializeKipDatabase()
      .then(() => hydrateStoreFromDatabase())
      .then((data) => {
        if (data) {
          hydrateFromDisk(data);
        } else {
          markHydrated();
        }
      })
      .catch(() => {
        markHydrated();
      })
      // If the app was killed during a map download, save the pack now.
      .then(() => recoverPendingMapPack())
      .catch(() => {});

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
  }, [hydrateFromDisk, markHydrated, setIsOffline]);

  const hasMapDownloaded = hasAnyDownloadedOfflineMap(offlineRegions);
  const downloadRunning = useDownloadJob((s) => s.status === 'downloading');

  useEffect(() => {
    if (!hydrated) return;
    // A map download is in progress. Let the user stay where they are; the
    // map screen gate shows the progress, and the map opens when it finishes.
    if (downloadRunning) return;
    const inOnboarding = segments[0] === 'onboarding';
    if ((!onboardingCompleted || !hasMapDownloaded) && !inOnboarding) {
      router.replace('/onboarding');
    }
  }, [downloadRunning, hasMapDownloaded, hydrated, onboardingCompleted, router, segments]);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="onboarding"
          options={{
            gestureEnabled: false,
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
