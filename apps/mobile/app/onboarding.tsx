import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { OfflineRegion } from '@kip/shared-types';
import { KipMascot } from '../src/components/KipMascot';
import {
  CheckCircleIcon,
  DownloadIcon,
  GpsIcon,
  MapIcon,
  ShieldIcon,
  SparkleAiIcon,
} from '../src/components/KipIcons';
import { KipBadge, KipSkeletonRow, TactileButton, TactilePressable } from '../src/components/KipUI';
import {
  fetchOfflineRegionManifest,
  getSharedOfflineRegionManager,
  hydrateRegionStatus,
} from '../src/features/offline-regions/regionManager';
import { useKipTheme } from '../src/theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_ICON_BADGE_COLORS,
  KIP_RADII,
  KIP_SPACING,
  KIP_TYPOGRAPHY,
} from '../src/theme/tokens';
import { KipTopoBackdrop } from '../src/components/KipTopoBackdrop';
import { requestLocationPermissions } from '../src/features/tracking/backgroundTracker';
import { useKipStore } from '../src/store/useKipStore';

const FEATURES = [
  {
    key: 'offline',
    title: 'Offline Maps & Routing',
    description:
      'Download SHA-256 verified regional tiles and routing graphs to navigate cleanly in airplane mode.',
    iconBg: KIP_ICON_BADGE_COLORS.maps,
    renderIcon: () => <MapIcon size={20} color="#FFFFFF" />,
  },
  {
    key: 'gps',
    title: 'Private Background GPS',
    description:
      'Your GPS tracks stay in local SQLite by default. Background GPS runs only while you actively record.',
    iconBg: KIP_ICON_BADGE_COLORS.privacy,
    renderIcon: () => <ShieldIcon size={20} color="#FFFFFF" />,
  },
  {
    key: 'ai',
    title: 'On-Device Local AI',
    description:
      'Optionally install quantized GGUF models that answer locally on your phone with zero cloud fallback.',
    iconBg: KIP_ICON_BADGE_COLORS.ai,
    renderIcon: () => <SparkleAiIcon size={20} color="#FFFFFF" />,
  },
] as const;

export default function OnboardingScreen() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const completeOnboarding = useKipStore((s) => s.completeOnboarding);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const setOfflineRegions = useKipStore((s) => s.setOfflineRegions);
  const [permStatus, setPermStatus] = useState<{
    granted: boolean;
    message: string;
  } | null>(null);
  const [requestingPerm, setRequestingPerm] = useState(false);
  const [loadingRegions, setLoadingRegions] = useState(false);
  const [downloadingRegionId, setDownloadingRegionId] = useState<string | null>(null);
  const [regionNote, setRegionNote] = useState<string | null>(null);

  useEffect(() => {
    if (offlineRegions.length > 0) return;
    let active = true;
    setLoadingRegions(true);
    void fetchOfflineRegionManifest()
      .then((regions) => {
        if (active && regions.length > 0) {
          setOfflineRegions(regions);
        }
      })
      .catch(() => {
        if (active) {
          setRegionNote('Connect to Wi-Fi anytime to fetch downloadable region packs.');
        }
      })
      .finally(() => {
        if (active) setLoadingRegions(false);
      });
    return () => {
      active = false;
    };
  }, [offlineRegions.length, setOfflineRegions]);

  const handleDownloadRegion = async (region: OfflineRegion) => {
    setRegionNote(null);
    setDownloadingRegionId(region.id);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const manager = getSharedOfflineRegionManager();
      const updatedResources = [];
      for (const res of region.resources) {
        const result = await manager.downloadResource(res, () => {});
        updatedResources.push(result);
      }
      const nextRegion = hydrateRegionStatus({ ...region, resources: updatedResources });
      setOfflineRegions(
        offlineRegions.map((r) => (r.id === region.id ? nextRegion : r)),
      );
      if (nextRegion.navigationReady) {
        setRegionNote(`${region.name} verified & ready for airplane-mode navigation.`);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        setRegionNote(`Downloaded ${region.name}. Check SHA-256 or upload assets to your release.`);
      }
    } catch (err) {
      setRegionNote(err instanceof Error ? err.message : 'Unable to download region pack.');
    } finally {
      setDownloadingRegionId(null);
    }
  };

  const handleEnableLocation = async () => {
    setRequestingPerm(true);
    try {
      const res = await requestLocationPermissions(false);
      if (res.foregroundGranted) {
        setPermStatus({
          granted: true,
          message: 'Location enabled for offline maps & GPS tracking.',
        });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        setPermStatus({
          granted: false,
          message: 'Location denied. You can enable it anytime in system settings.',
        });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
    } finally {
      setRequestingPerm(false);
    }
  };

  const handleContinueAsGuest = () => {
    completeOnboarding();
    router.replace('/(tabs)');
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <KipTopoBackdrop />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + KIP_SPACING.xl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View
            style={[
              styles.mascotHalo,
              { backgroundColor: colors.primaryContainer },
            ]}
          >
            <KipMascot state="idle" size={92} />
          </View>
          <Text
            accessibilityRole="header"
            style={[KIP_TYPOGRAPHY.largeTitle, styles.heroTitle, { color: colors.text }]}
          >
            Welcome to KIP
          </Text>
          <Text
            style={[
              KIP_TYPOGRAPHY.body,
              {
                color: colors.textSecondary,
                textAlign: 'center',
                marginTop: KIP_SPACING.sm,
                maxWidth: 310,
              },
            ]}
          >
            Find your way and keep your journey — even without a signal.
          </Text>
        </View>

        <View style={styles.featureList}>
          {FEATURES.map((feat) => (
            <View
              key={feat.key}
              style={[
                styles.featureCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth: KIP_BORDER_WIDTH,
                  borderBottomWidth: 3,
                  borderBottomColor: colors.shellShadow,
                },
              ]}
            >
              <View
                style={[styles.featureBadge, { backgroundColor: feat.iconBg }]}
              >
                {feat.renderIcon()}
              </View>
              <View style={styles.featureTextCol}>
                <Text
                  style={[KIP_TYPOGRAPHY.headline, { color: colors.text }]}
                >
                  {feat.title}
                </Text>
                <Text
                  style={[
                    KIP_TYPOGRAPHY.subhead,
                    { color: colors.textSecondary, marginTop: 4 },
                  ]}
                >
                  {feat.description}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Optional First Offline Region Pack */}
        <View style={styles.regionSection}>
          <Text
            style={[
              KIP_TYPOGRAPHY.subhead,
              { color: colors.primary, fontWeight: '700', marginBottom: 8 },
            ]}
          >
            Download Your First Offline Region (Optional)
          </Text>
          {loadingRegions ? (
            <KipSkeletonRow />
          ) : offlineRegions.length > 0 ? (
            offlineRegions.slice(0, 3).map((region) => {
              const busy = downloadingRegionId === region.id;
              return (
                <TactilePressable
                  key={region.id}
                  disabled={busy}
                  onPress={() => void handleDownloadRegion(region)}
                  haptic="light"
                  contentStyle={[
                    styles.regionRow,
                    { backgroundColor: colors.surfaceContainerLow },
                  ]}
                >
                  <View
                    style={[
                      styles.regionIcon,
                      { backgroundColor: KIP_ICON_BADGE_COLORS.maps },
                    ]}
                  >
                    <DownloadIcon size={18} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[KIP_TYPOGRAPHY.headline, { color: colors.text }]}>
                      {region.name}
                    </Text>
                    <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.textSecondary }]}>
                      {region.countryCode} · v{region.version}
                    </Text>
                  </View>
                  <KipBadge
                    label={
                      busy
                        ? 'Downloading...'
                        : region.navigationReady
                          ? 'Nav Ready'
                          : 'Download'
                    }
                    tone={region.navigationReady ? 'success' : 'secondary'}
                  />
                </TactilePressable>
              );
            })
          ) : null}
          {regionNote ? (
            <Text
              style={[
                KIP_TYPOGRAPHY.footnote,
                { color: colors.textSecondary, marginTop: 6 },
              ]}
            >
              {regionNote}
            </Text>
          ) : null}
        </View>
      </ScrollView>

      {/* Bottom Thumb-Zone CTA Dock */}
      <View
        style={[
          styles.footerDock,
          {
            backgroundColor: colors.surfaceContainerLow,
            paddingBottom: Math.max(insets.bottom, KIP_SPACING.lg),
          },
        ]}
      >
        {permStatus ? (
          <View
            style={[
              styles.permFeedback,
              {
                backgroundColor: permStatus.granted
                  ? colors.primaryContainer
                  : colors.tertiaryContainer,
              },
            ]}
          >
            <CheckCircleIcon
              size={16}
              color={
                permStatus.granted
                  ? colors.onPrimaryContainer
                  : colors.onTertiaryContainer
              }
            />
            <Text
              style={[
                KIP_TYPOGRAPHY.footnote,
                {
                  color: permStatus.granted
                    ? colors.onPrimaryContainer
                    : colors.onTertiaryContainer,
                  fontWeight: '600',
                  flex: 1,
                },
              ]}
            >
              {permStatus.message}
            </Text>
          </View>
        ) : null}

        <TactileButton
          label={
            permStatus?.granted ? 'Location Access Enabled' : 'Allow Location Access'
          }
          variant="secondary"
          size="lg"
          fullWidth
          loading={requestingPerm}
          icon={<GpsIcon size={18} color={colors.onSecondaryContainer} />}
          onPress={() => void handleEnableLocation()}
        />

        <TactileButton
          label="Start Exploring"
          variant="primary"
          size="lg"
          fullWidth
          onPress={handleContinueAsGuest}
        />

        <Text
          style={[
            KIP_TYPOGRAPHY.footnote,
            { color: colors.textSecondary, textAlign: 'center', marginTop: 2 },
          ]}
        >
          100% offline. All maps, tracks, and AI stay on your device.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingBottom: KIP_SPACING.xl,
    flexGrow: 1,
    justifyContent: 'center',
  },
  hero: {
    alignItems: 'center',
    marginBottom: KIP_SPACING.xl,
  },
  mascotHalo: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    marginTop: KIP_SPACING.lg,
    textAlign: 'center',
  },
  featureList: {
    gap: KIP_SPACING.md,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: KIP_SPACING.md,
    padding: KIP_SPACING.lg,
    borderRadius: KIP_RADII.xl,
  },
  featureBadge: {
    width: 44,
    height: 44,
    borderRadius: KIP_RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  featureTextCol: {
    flex: 1,
  },
  regionSection: {
    marginTop: KIP_SPACING.xl,
    gap: KIP_SPACING.sm,
  },
  regionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
    padding: KIP_SPACING.lg,
    borderRadius: KIP_RADII.xl,
  },
  regionIcon: {
    width: 40,
    height: 40,
    borderRadius: KIP_RADII.iconBadge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerDock: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingTop: KIP_SPACING.lg,
    borderTopLeftRadius: KIP_RADII.sheet,
    borderTopRightRadius: KIP_RADII.sheet,
    gap: KIP_SPACING.md,
  },
  permFeedback: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.sm,
    paddingHorizontal: KIP_SPACING.md,
    paddingVertical: 10,
    borderRadius: KIP_RADII.md,
  },
});
