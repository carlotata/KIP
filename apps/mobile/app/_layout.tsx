import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Network from 'expo-network';
import { useFonts } from 'expo-font';
import {
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
} from '@expo-google-fonts/space-grotesk';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import {
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
} from '@expo-google-fonts/jetbrains-mono';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KipThemeProvider, useKipTheme } from '../src/theme/ThemeProvider';
import { initializeKipDatabase } from '../src/database/client';
import { hydrateStoreFromDatabase } from '../src/database/repository';
import { hasAnyDownloadedOfflineMap } from '../src/features/offline-regions/localRadiusPack';
import { recoverPendingMapPack } from '../src/features/offline-regions/pendingPack';
import {
  reconcileRunningDownload,
  resumePendingDownloadIfAny,
  useDownloadJob,
} from '../src/features/offline-regions/downloadJob';
import { CURATED_GGUF_MODELS } from '../src/features/ai/deviceCapability';
import { autoLoadInstalledModel, scanInstalledModels } from '../src/features/ai/modelManager';
import { useKipStore } from '../src/store/useKipStore';
import { configureNotificationChannels } from '../src/services/notifications';
import { UpdateModal } from '../src/components/UpdateModal';
import { KipAppSkeleton } from '../src/components/KipAppSkeleton';
import { KipBrandMark } from '../src/components/KipBrandMark';
import {
  maybeOpenUpdatePrompt,
  snoozeUpdatePrompt,
  useUpdatePrompt,
} from '../src/features/updates/updatePrompt';

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { colors } = useKipTheme();
  const router = useRouter();
  const segments = useSegments();
  const [privacyShieldVisible, setPrivacyShieldVisible] = useState(false);
  // Keeps the custom loader on top until the first route (onboarding, legal or
  // tabs) is settled, so a page never flashes before the loader.
  const [gateSettled, setGateSettled] = useState(false);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setPrivacyShieldVisible(nextState !== 'active');
      // The native map pack keeps downloading in the background. On return,
      // save it if it finished while the JS thread was paused.
      if (nextState === 'active') {
        void reconcileRunningDownload();
      }
    });
    return () => sub.remove();
  }, []);

  const hydrated = useKipStore((s) => s.hydrated);
  const onboardingCompleted = useKipStore((s) => s.onboardingCompleted);
  const legalAccepted = useKipStore((s) => s.legalAccepted);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const hydrateFromDisk = useKipStore((s) => s.hydrateFromDisk);
  const markHydrated = useKipStore((s) => s.markHydrated);
  const setIsOffline = useKipStore((s) => s.setIsOffline);

  useEffect(() => {
    void initializeKipDatabase()
      .then(() => hydrateStoreFromDatabase())
      .then(async (data) => {
        // Recover any interrupted map pack BEFORE marking hydrated so we don't bounce to /onboarding
        await recoverPendingMapPack().catch(() => {});
        // Preload installed AI model state so the Guide tab never pops in late.
        const scanned = await scanInstalledModels(CURATED_GGUF_MODELS).catch(
          () => CURATED_GGUF_MODELS,
        );
        useKipStore.getState().setAiModels(scanned);
        if (data) {
          hydrateFromDisk(data);
        } else {
          markHydrated();
        }
        // Start any interrupted map download again with its saved center/radius.
        void resumePendingDownloadIfAny().catch(() => {});
        // The installed model is always active. Load its weights in the background.
        void autoLoadInstalledModel(scanned, scanned)
          .then((res) => {
            useKipStore.getState().setAiModels(res.models);
            if (res.loadedId) {
              useKipStore.getState().updateAiModel(res.loadedId, { status: 'loaded' });
              useKipStore.getState().setLoadedAiModel(res.loadedId);
            }
          })
          .catch(() => {});
      })
      .catch(() => {
        markHydrated();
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
  }, [hydrateFromDisk, markHydrated, setIsOffline]);

  const hasMapDownloaded = hasAnyDownloadedOfflineMap(offlineRegions);
  const downloadRunning = useDownloadJob((s) => s.status === 'downloading');
  const updatePromptVisible = useUpdatePrompt((s) => s.visible);
  const closeUpdatePrompt = useUpdatePrompt((s) => s.close);

  // Ask about a new release once per start, on any screen. The popup has a
  // Later button, and Later keeps KIP quiet for a day.
  useEffect(() => {
    if (!hydrated || !legalAccepted) return;
    // Start the check right away so the Update badge and popup react fast.
    const timer = setTimeout(() => {
      void maybeOpenUpdatePrompt();
    }, 400);
    return () => clearTimeout(timer);
  }, [hydrated, legalAccepted]);

  useEffect(() => {
    if (!hydrated) return;
    // A map download is in progress. Let the user stay where they are; the
    // map screen gate shows the progress, and the map opens when it finishes.
    if (downloadRunning) {
      setGateSettled(true);
      return;
    }
    const inOnboarding = segments[0] === 'onboarding';
    const inLegal = segments[0] === 'legal';
    if (inOnboarding || inLegal) {
      setGateSettled(true);
      return;
    }
    // The terms gate comes first: no map download runs before the user agrees.
    if (!legalAccepted) {
      router.replace('/legal?gate=1');
      return;
    }
    if (!onboardingCompleted || !hasMapDownloaded) {
      router.replace('/onboarding');
      return;
    }
    setGateSettled(true);
  }, [
    downloadRunning,
    hasMapDownloaded,
    hydrated,
    legalAccepted,
    onboardingCompleted,
    router,
    segments,
  ]);

  // Show true layout-matched skeleton until SQLite hydration & fonts finish
  // (eliminates the dead/empty map gate flash on app launch)
  if (!hydrated || !fontsReady) {
    return (
      <>
        <StatusBar style="dark" />
        <KipAppSkeleton />
      </>
    );
  }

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
        <Stack.Screen
          name="legal"
          options={{
            gestureEnabled: false,
          }}
        />
      </Stack>
      {!gateSettled ? (
        <View
          style={[
            StyleSheet.absoluteFillObject,
            { zIndex: 500, elevation: 40 },
          ]}
          pointerEvents="auto"
        >
          <KipAppSkeleton />
        </View>
      ) : null}
      <UpdateModal
        visible={updatePromptVisible}
        onClose={() => {
          closeUpdatePrompt();
          void snoozeUpdatePrompt();
        }}
      />
      {privacyShieldVisible ? (
        <View
          style={[
            StyleSheet.absoluteFillObject,
            {
              backgroundColor: colors.background,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              zIndex: 999,
            },
          ]}
        >
          <KipBrandMark size={64} backgroundColor={colors.primary} color={colors.onPrimary} />
          <Text
            style={{
              fontFamily: 'SpaceGrotesk_700Bold',
              fontSize: 22,
              color: colors.primary,
              letterSpacing: 4,
            }}
          >
            KIP
          </Text>
        </View>
      ) : null}
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });

  return (
    <SafeAreaProvider>
      <KipThemeProvider>
        <RootNavigator fontsReady={fontsLoaded || Boolean(fontError)} />
      </KipThemeProvider>
    </SafeAreaProvider>
  );
}
