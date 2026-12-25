import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AIModelSpec, AIModelStatus, ActivityVisibility } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_ICON_BADGE_COLORS,
  KIP_RADII,
  KIP_SPACING,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import { KipMascot } from '../../src/components/KipMascot';
import {
  CompassIcon,
  CpuIcon,
  DownloadIcon,
  LayersIcon,
  MoonIcon,
  PlusIcon,
  SettingsIcon,
  ShieldIcon,
  SunIcon,
} from '../../src/components/KipIcons';
import {
  InsetGroupedSection,
  InsetRow,
  KipBadge,
  LargeTitleHeader,
  SegmentedControl,
} from '../../src/components/KipUI';
import {
  cancelGgufDownload,
  downloadGgufModel,
  getSharedLocalAiEngine,
  scanInstalledModels,
} from '../../src/features/ai/modelManager';
import { notifyDownloadVerified } from '../../src/services/notifications';
import {
  fetchOfflineRegionManifest,
  getSharedOfflineRegionManager,
  hydrateRegionStatus,
} from '../../src/features/offline-regions/regionManager';

const VISIBILITY_CYCLE: readonly ActivityVisibility[] = [
  'private',
  'followers',
  'public',
];

function formatVisibilityLabel(v: ActivityVisibility): string {
  if (v === 'followers') return 'Followers';
  if (v === 'public') return 'Public';
  return 'Private';
}

function formatModelStatus(status: AIModelStatus): {
  label: string;
  tone: 'success' | 'accent' | 'danger' | 'neutral';
} {
  switch (status) {
    case 'loaded':
      return { label: 'Loaded', tone: 'success' };
    case 'installed':
      return { label: 'Installed', tone: 'success' };
    case 'downloading':
      return { label: 'Downloading', tone: 'accent' };
    case 'verifying':
      return { label: 'Verifying', tone: 'accent' };
    case 'failed':
      return { label: 'Failed', tone: 'danger' };
    case 'incompatible':
      return { label: 'Low RAM', tone: 'danger' };
    case 'available':
    default:
      return { label: 'Available', tone: 'neutral' };
  }
}

export default function ProfileScreen() {
  const { colors, isDark } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [aiStatusNote, setAiStatusNote] = useState<string | null>(null);
  const [regionStatusNote, setRegionStatusNote] = useState<string | null>(null);
  const [fetchingRegions, setFetchingRegions] = useState(false);

  const user = useKipStore((s) => s.user);
  const activities = useKipStore((s) => s.activities);
  const savedPlaces = useKipStore((s) => s.savedPlaces);
  const settings = useKipStore((s) => s.settings);
  const updateSettings = useKipStore((s) => s.updateSettings);
  const aiModels = useKipStore((s) => s.aiModels);
  const setAiModels = useKipStore((s) => s.setAiModels);
  const updateAiModel = useKipStore((s) => s.updateAiModel);
  const setLoadedAiModel = useKipStore((s) => s.setLoadedAiModel);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const setOfflineRegions = useKipStore((s) => s.setOfflineRegions);
  const privacyZones = useKipStore((s) => s.privacyZones);
  const addPrivacyZone = useKipStore((s) => s.addPrivacyZone);
  const currentLocation = useKipStore((s) => s.currentLocation);

  useEffect(() => {
    void scanInstalledModels(aiModels).then((scanned) => {
      setAiModels(scanned);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleModelPress = async (model: AIModelSpec) => {
    setAiStatusNote(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (model.status === 'downloading') {
      await cancelGgufDownload(model.id);
      updateAiModel(model.id, { status: 'available', downloadedBytes: 0, localPath: null });
      setAiStatusNote(`Cancelled download of ${model.name}.`);
      return;
    }

    if (model.status === 'loaded') {
      await getSharedLocalAiEngine().unload();
      updateAiModel(model.id, { status: 'installed' });
      setLoadedAiModel(null);
      setAiStatusNote(`Unloaded ${model.name} from memory.`);
      return;
    }

    if (model.status === 'installed') {
      try {
        setAiStatusNote(`Loading ${model.name} into local RAM...`);
        await getSharedLocalAiEngine().loadModel(model);
        for (const other of aiModels) {
          if (other.id !== model.id && other.status === 'loaded') {
            updateAiModel(other.id, { status: 'installed' });
          }
        }
        updateAiModel(model.id, { status: 'loaded' });
        setLoadedAiModel(model.id);
        setAiStatusNote(`${model.name} is loaded locally and ready in KIP AI.`);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (err) {
        setAiStatusNote(err instanceof Error ? err.message : 'Unable to load model.');
      }
      return;
    }

    updateAiModel(model.id, { status: 'downloading', downloadedBytes: 0 });
    const res = await downloadGgufModel(model, (written) => {
      updateAiModel(model.id, { downloadedBytes: written });
    });
    if (res.ok && res.localPath) {
      updateAiModel(model.id, {
        status: 'installed',
        localPath: res.localPath,
        downloadedBytes: model.fileSizeBytes,
      });
      setAiStatusNote(`${model.name} downloaded. Tap again to load into RAM.`);
      void notifyDownloadVerified(model.name);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      updateAiModel(model.id, { status: 'failed', downloadedBytes: 0 });
      setAiStatusNote(res.error ?? 'Model download failed.');
    }
  };

  const navReadyCount = offlineRegions.filter((r) => r.navigationReady).length;

  const handleFetchRegions = async () => {
    setFetchingRegions(true);
    setRegionStatusNote(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const list = await fetchOfflineRegionManifest();
      setOfflineRegions(list);
      setRegionStatusNote(`Loaded ${list.length} region pack${list.length === 1 ? '' : 's'} from manifest.`);
    } catch (err) {
      setRegionStatusNote(err instanceof Error ? err.message : 'Unable to fetch region manifest.');
    } finally {
      setFetchingRegions(false);
    }
  };

  const handleDownloadRegion = async (region: (typeof offlineRegions)[number]) => {
    setRegionStatusNote(`Downloading ${region.name}...`);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const manager = getSharedOfflineRegionManager();
      const updated = [];
      for (const res of region.resources) {
        updated.push(await manager.downloadResource(res, () => {}));
      }
      const next = hydrateRegionStatus({ ...region, resources: updated });
      setOfflineRegions(offlineRegions.map((r) => (r.id === region.id ? next : r)));
      setRegionStatusNote(
        next.navigationReady
          ? `${region.name} verified & ready for offline navigation.`
          : `Downloaded ${region.name}. Upload verified .pmtiles & graph assets to complete.`,
      );
    } catch (err) {
      setRegionStatusNote(err instanceof Error ? err.message : 'Region download failed.');
    }
  };

  const handleAddHomePrivacyZone = () => {
    const now = Date.now();
    addPrivacyZone({
      id: `pz_${now}`,
      userId: null,
      name: `Privacy Zone ${privacyZones.length + 1}`,
      centerLat: currentLocation?.latitude ?? 14.5995,
      centerLng: currentLocation?.longitude ?? 120.9842,
      radiusMeters: 300,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const handleCycleVisibility = () => {
    const idx = VISIBILITY_CYCLE.indexOf(settings.defaultActivityVisibility);
    const next = VISIBILITY_CYCLE[(idx + 1) % VISIBILITY_CYCLE.length] ?? 'private';
    updateSettings({ defaultActivityVisibility: next });
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: Math.max(insets.bottom, KIP_SPACING.lg) + 28 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <LargeTitleHeader title="Profile" />

      {/* Material 3 Expressive 100% Offline Device Card */}
      <View
        style={[
          styles.identityCard,
          {
            backgroundColor: colors.primaryContainer,
          },
        ]}
      >
        <View style={styles.identityTop}>
          <View
            style={[
              styles.identityAvatar,
              { backgroundColor: colors.surfaceContainerLowest },
            ]}
          >
            <KipMascot state="idle" size={50} />
          </View>
          <View style={styles.identityMeta}>
            <Text
              style={[
                KIP_TYPOGRAPHY.title1,
                { color: colors.onPrimaryContainer },
              ]}
            >
              {user.displayName}
            </Text>
            <View style={styles.identityBadges}>
              <KipBadge label="100% Offline" tone="neutral" />
              <KipBadge label="On-Device SQLite" tone="secondary" />
            </View>
          </View>
        </View>
        <Text
          style={[
            KIP_TYPOGRAPHY.subhead,
            { color: colors.onPrimaryContainer, opacity: 0.86, marginTop: KIP_SPACING.md },
          ]}
        >
          {activities.length} local journey{activities.length === 1 ? '' : 's'} ·{' '}
          {savedPlaces.length} saved place{savedPlaces.length === 1 ? '' : 's'}. Zero accounts, zero cloud servers.
        </Text>
      </View>

      {/* Offline & Maps */}
      <InsetGroupedSection
        title="Offline & Maps"
        actionLabel={fetchingRegions ? 'Loading...' : 'Refresh'}
        onAction={() => void handleFetchRegions()}
        footer={
          regionStatusNote ??
          (offlineRegions.length === 0
            ? 'Tap Refresh over Wi-Fi to load downloadable regional packs from your manifest.'
            : 'Tap any region to download & verify its map tiles and routing graph with SHA-256.')
        }
      >
        <InsetRow
          title="Offline Regions"
          subtitle={
            offlineRegions.length === 0
              ? 'No regional packs installed yet'
              : `${navReadyCount} of ${offlineRegions.length} navigation-ready`
          }
          icon={<LayersIcon size={18} color="#FFFFFF" />}
          iconBg={KIP_ICON_BADGE_COLORS.maps}
          value={String(offlineRegions.length)}
          onPress={() => void handleFetchRegions()}
          rightAccessory={
            <KipBadge
              label={navReadyCount > 0 ? 'SHA-256' : 'Fetch'}
              tone={navReadyCount > 0 ? 'success' : 'secondary'}
            />
          }
        />
        {offlineRegions.map((region) => (
          <InsetRow
            key={region.id}
            title={region.name}
            subtitle={`${Math.round(region.downloadedBytes / 1_000_000)} / ${Math.round(region.totalBytes / 1_000_000)} MB · v${region.version}`}
            icon={<DownloadIcon size={18} color="#FFFFFF" />}
            iconBg={KIP_ICON_BADGE_COLORS.maps}
            onPress={() => void handleDownloadRegion(region)}
            rightAccessory={
              <KipBadge
                label={region.navigationReady ? 'Nav Ready' : 'Download'}
                tone={region.navigationReady ? 'success' : 'accent'}
              />
            }
          />
        ))}
      </InsetGroupedSection>

      {/* On-Device AI */}
      <InsetGroupedSection
        title="On-Device AI"
        footer={
          aiStatusNote ??
          'Tap a model to Download, then tap again to Load into RAM. Runs 100% locally via llama.cpp — zero cloud fallback.'
        }
      >
        {aiModels.map((m) => {
          const badge = formatModelStatus(m.status);
          const pct =
            m.status === 'downloading' && m.fileSizeBytes > 0
              ? Math.min(99, Math.round((m.downloadedBytes / m.fileSizeBytes) * 100))
              : null;
          const badgeLabel =
            pct !== null
              ? `${pct}% (Tap Cancel)`
              : m.status === 'available'
                ? 'Download'
                : m.status === 'installed'
                  ? 'Tap to Load'
                  : badge.label;
          return (
            <InsetRow
              key={m.id}
              title={m.name}
              subtitle={`${(m.fileSizeBytes / 1_000_000).toFixed(0)} MB · Min ${Math.round(m.minRamMb / 1024)} GB RAM · ${m.license}`}
              icon={<CpuIcon size={18} color="#FFFFFF" />}
              iconBg={KIP_ICON_BADGE_COLORS.ai}
              onPress={() => void handleModelPress(m)}
              rightAccessory={<KipBadge label={badgeLabel} tone={badge.tone} />}
            />
          );
        })}
      </InsetGroupedSection>

      {/* Privacy & Safety */}
      <InsetGroupedSection
        title="Privacy & Safety"
        footer="Privacy zones automatically trim start and end coordinates on exported tracks."
      >
        {privacyZones.map((z) => (
          <InsetRow
            key={z.id}
            title={z.name}
            subtitle={`${z.radiusMeters}m radius · ${z.centerLat.toFixed(4)}, ${z.centerLng.toFixed(4)}`}
            icon={<ShieldIcon size={18} color="#FFFFFF" />}
            iconBg={KIP_ICON_BADGE_COLORS.privacy}
            rightAccessory={
              <KipBadge
                label={z.enabled ? 'Active' : 'Off'}
                tone={z.enabled ? 'success' : 'neutral'}
              />
            }
          />
        ))}
        <InsetRow
          title="+ Add 300m Zone"
          subtitle={
            privacyZones.length === 0
              ? 'Protect home or work start/end points'
              : `${privacyZones.length} active zone${privacyZones.length === 1 ? '' : 's'} configured`
          }
          icon={<PlusIcon size={18} color="#FFFFFF" />}
          iconBg={KIP_ICON_BADGE_COLORS.privacy}
          tintTitle
          onPress={handleAddHomePrivacyZone}
          haptic="none"
          showChevron={false}
        />
        <InsetRow
          title="Default Visibility"
          subtitle="Applied to newly recorded journeys"
          icon={<ShieldIcon size={18} color="#FFFFFF" filled />}
          iconBg={KIP_ICON_BADGE_COLORS.privacy}
          value={formatVisibilityLabel(settings.defaultActivityVisibility)}
          onPress={handleCycleVisibility}
          showChevron
        />
      </InsetGroupedSection>

      {/* Preferences */}
      <InsetGroupedSection title="Preferences">
        <InsetRow
          title="Appearance"
          icon={
            isDark ? (
              <MoonIcon size={18} color="#FFFFFF" />
            ) : (
              <SunIcon size={18} color="#FFFFFF" />
            )
          }
          iconBg={KIP_ICON_BADGE_COLORS.preferences}
          rightAccessory={
            <SegmentedControl
              options={[
                { value: 'dark', label: 'Dark' },
                { value: 'light', label: 'Light' },
              ]}
              value={isDark ? 'dark' : 'light'}
              onChange={(next) => updateSettings({ theme: next })}
              style={styles.appearanceSegment}
            />
          }
        />
        <InsetRow
          title="Units"
          icon={<SettingsIcon size={18} color="#FFFFFF" />}
          iconBg={KIP_ICON_BADGE_COLORS.preferences}
          rightAccessory={
            <SegmentedControl
              options={[
                { value: 'metric', label: 'Metric' },
                { value: 'imperial', label: 'Imperial' },
              ]}
              value={settings.units}
              onChange={(next) => updateSettings({ units: next })}
              style={styles.unitsSegment}
            />
          }
        />
        <InsetRow
          title="View Onboarding"
          subtitle="Revisit permissions & offline guide"
          icon={<CompassIcon size={18} color="#FFFFFF" />}
          iconBg={KIP_ICON_BADGE_COLORS.explore}
          onPress={() => router.push('/onboarding')}
          showChevron
        />
      </InsetGroupedSection>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: KIP_SPACING.lg,
  },
  identityCard: {
    borderRadius: KIP_RADII.sheet,
    padding: KIP_SPACING.section,
  },
  identityTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
  },
  identityAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityMeta: {
    flex: 1,
    minWidth: 0,
  },
  identityBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  appearanceSegment: {
    width: 148,
  },
  unitsSegment: {
    width: 162,
  },
});
