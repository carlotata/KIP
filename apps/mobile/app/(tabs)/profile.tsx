import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import type { AIModelSpec, AIModelStatus } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_ICON_BADGE_COLORS,
  KIP_RADII,
  KIP_SPACING,
} from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import { KipTopoBackdrop } from '../../src/components/KipTopoBackdrop';
import { UpdateModal } from '../../src/components/UpdateModal';
import {
  BellIcon,
  CpuIcon,
  DownloadIcon,
  FrameAreaIcon,
  PinIcon,
  PlusIcon,
  SettingsIcon,
  ShieldIcon,
  TrashIcon,
  UpdateIcon,
} from '../../src/components/KipIcons';
import {
  InsetGroupedSection,
  InsetRow,
  KipBadge,
  LargeTitleHeader,
  SegmentedControl,
  TactilePressable,
} from '../../src/components/KipUI';
import {
  cancelGgufDownload,
  downloadGgufModel,
  getSharedLocalAiEngine,
  scanInstalledModels,
} from '../../src/features/ai/modelManager';
import { removeOfflineMapPack } from '../../src/features/offline-regions/mapPackDownloader';
import {
  getNotificationPermissionStatus,
  notifyDownloadVerified,
  requestNotificationPermission,
  type NotificationPermState,
} from '../../src/services/notifications';
import { getCurrentAppVersion } from '../../src/services/appUpdater';

function formatModelStatus(status: AIModelStatus): {
  label: string;
  tone: 'success' | 'accent' | 'danger' | 'neutral';
} {
  switch (status) {
    case 'loaded':
      return { label: 'Loaded', tone: 'success' };
    case 'installed':
      return { label: 'Ready', tone: 'success' };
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
      return { label: 'Download', tone: 'neutral' };
  }
}

export default function ProfileScreen() {
  const { colors } = useKipTheme();
  const router = useRouter();
  const [aiStatusNote, setAiStatusNote] = useState<string | null>(null);
  const [notifPerm, setNotifPerm] = useState<NotificationPermState>('undetermined');
  const [showUpdateModal, setShowUpdateModal] = useState(false);

  const settings = useKipStore((s) => s.settings);
  const updateSettings = useKipStore((s) => s.updateSettings);
  const aiModels = useKipStore((s) => s.aiModels);
  const setAiModels = useKipStore((s) => s.setAiModels);
  const updateAiModel = useKipStore((s) => s.updateAiModel);
  const setLoadedAiModel = useKipStore((s) => s.setLoadedAiModel);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const removeOfflineRegion = useKipStore((s) => s.removeOfflineRegion);
  const privacyZones = useKipStore((s) => s.privacyZones);
  const addPrivacyZone = useKipStore((s) => s.addPrivacyZone);
  const removePrivacyZone = useKipStore((s) => s.removePrivacyZone);
  const currentLocation = useKipStore((s) => s.currentLocation);

  useEffect(() => {
    void scanInstalledModels(aiModels).then(setAiModels);
    void getNotificationPermissionStatus().then(setNotifPerm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEnableNotifications = async () => {
    const granted = await requestNotificationPermission();
    setNotifPerm(granted ? 'granted' : 'denied');
    void Haptics.notificationAsync(
      granted
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Warning,
    );
  };

  const handleModelPress = async (model: AIModelSpec) => {
    setAiStatusNote(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (model.status === 'downloading') {
      await cancelGgufDownload(model.id);
      updateAiModel(model.id, { status: 'available', downloadedBytes: 0, localPath: null });
      return;
    }

    if (model.status === 'loaded') {
      await getSharedLocalAiEngine().unload();
      updateAiModel(model.id, { status: 'installed' });
      setLoadedAiModel(null);
      return;
    }

    if (model.status === 'installed') {
      try {
        setAiStatusNote(`Loading ${model.name}...`);
        await getSharedLocalAiEngine().loadModel(model);
        for (const other of aiModels) {
          if (other.id !== model.id && other.status === 'loaded') {
            updateAiModel(other.id, { status: 'installed' });
          }
        }
        updateAiModel(model.id, { status: 'loaded' });
        setLoadedAiModel(model.id);
        setAiStatusNote(`${model.name} active.`);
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
      setAiStatusNote(`${model.name} downloaded. Tap to load.`);
      void notifyDownloadVerified(model.name);
    } else {
      updateAiModel(model.id, { status: 'failed', downloadedBytes: 0 });
      setAiStatusNote(res.error ?? 'Download failed.');
    }
  };

  const handleDeleteRegion = async (regionId: string) => {
    const target = offlineRegions.find((r) => r.id === regionId);
    if (target) {
      await removeOfflineMapPack(target);
    }
    removeOfflineRegion(regionId);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleAddPrivacyZone = () => {
    const now = Date.now();
    addPrivacyZone({
      id: `pz_${now}`,
      userId: null,
      name: `Zone ${privacyZones.length + 1}`,
      centerLat: currentLocation?.latitude ?? 0,
      centerLng: currentLocation?.longitude ?? 0,
      radiusMeters: 300,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const appVersion = getCurrentAppVersion();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <KipTopoBackdrop />
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <LargeTitleHeader
          title="Maps & Setup"
          subtitle="Manage downloaded radius maps, local AI, and units"
        />

        {/* Local Radius Offline Maps */}
        <InsetGroupedSection
          title="Downloaded Local Maps"
          actionLabel="+ Add Area"
          onAction={() => router.push('/onboarding')}
          footer="Drag the map and select a 5–30 km radius so downloads stay fast and lightweight."
        >
          <InsetRow
            title="Drag & Download Map Area"
            subtitle="Frame any city or neighborhood worldwide"
            icon={<FrameAreaIcon size={18} color="#FFFFFF" />}
            iconBg={KIP_ICON_BADGE_COLORS.maps}
            tintTitle
            onPress={() => router.push('/onboarding')}
            showChevron
          />
          <InsetRow
            title="Saved Offline Places"
            subtitle="Manage pinned trailheads, home, and work spots"
            icon={<PinIcon size={18} color="#FFFFFF" />}
            iconBg={KIP_ICON_BADGE_COLORS.explore}
            onPress={() => router.push('/(tabs)/explore')}
            showChevron
          />
          {offlineRegions.map((region) => (
            <InsetRow
              key={region.id}
              title={region.name}
              subtitle={`${(region.totalBytes / 1_000_000).toFixed(1)} MB · Offline Map + Routing`}
              icon={<DownloadIcon size={18} color="#FFFFFF" />}
              iconBg={KIP_ICON_BADGE_COLORS.explore}
              rightAccessory={
                <View style={styles.rowActions}>
                  <KipBadge
                    label={region.navigationReady ? 'Ready' : 'Incomplete'}
                    tone={region.navigationReady ? 'success' : 'accent'}
                  />
                  <TactilePressable
                    onPress={() => void handleDeleteRegion(region.id)}
                    accessibilityLabel={`Remove ${region.name}`}
                    contentStyle={styles.deleteBtn}
                  >
                    <TrashIcon size={16} color={colors.danger} />
                  </TactilePressable>
                </View>
              }
            />
          ))}
        </InsetGroupedSection>

        {/* On-Device AI Models */}
        <InsetGroupedSection
          title="Offline AI Models"
          footer={
            aiStatusNote ??
            'Optional local GGUF models run 100% on your device without internet.'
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
                ? `${pct}%`
                : m.status === 'installed'
                  ? 'Load'
                  : badge.label;
            return (
              <InsetRow
                key={m.id}
                title={m.name}
                subtitle={`${(m.fileSizeBytes / 1_000_000).toFixed(0)} MB · ${Math.round(m.minRamMb / 1024)} GB RAM`}
                icon={<CpuIcon size={18} color="#FFFFFF" />}
                iconBg={KIP_ICON_BADGE_COLORS.ai}
                onPress={() => void handleModelPress(m)}
                rightAccessory={<KipBadge label={badgeLabel} tone={badge.tone} />}
              />
            );
          })}
        </InsetGroupedSection>

        {/* Direct Preferences (Light Mode Always — Units, Privacy & Updates Only) */}
        <InsetGroupedSection title="System">
          <InsetRow
            title="Distance Units"
            icon={<SettingsIcon size={18} color="#FFFFFF" />}
            iconBg={KIP_ICON_BADGE_COLORS.preferences}
            rightAccessory={
              <SegmentedControl
                options={[
                  { value: 'metric', label: 'km' },
                  { value: 'imperial', label: 'mi' },
                ]}
                value={settings.units}
                onChange={(next) => updateSettings({ units: next })}
                style={styles.unitsSegment}
              />
            }
          />
          <InsetRow
            title="Local Alerts"
            subtitle={notifPerm === 'granted' ? 'Enabled' : 'Tap to allow'}
            icon={<BellIcon size={18} color="#FFFFFF" />}
            iconBg={KIP_ICON_BADGE_COLORS.notifications}
            onPress={() => void handleEnableNotifications()}
            rightAccessory={
              <KipBadge
                label={notifPerm === 'granted' ? 'On' : 'Allow'}
                tone={notifPerm === 'granted' ? 'success' : 'neutral'}
              />
            }
          />
          <InsetRow
            title="Add 300m Privacy Zone"
            subtitle={
              privacyZones.length === 0
                ? 'Mask home or work start/end points'
                : `${privacyZones.length} active zone${privacyZones.length === 1 ? '' : 's'}`
            }
            icon={<PlusIcon size={18} color="#FFFFFF" />}
            iconBg={KIP_ICON_BADGE_COLORS.privacy}
            onPress={handleAddPrivacyZone}
            showChevron={false}
          />
          {privacyZones.map((z) => (
            <InsetRow
              key={z.id}
              title={z.name}
              subtitle={`${z.centerLat.toFixed(3)}, ${z.centerLng.toFixed(3)}`}
              icon={<ShieldIcon size={18} color="#FFFFFF" />}
              iconBg={KIP_ICON_BADGE_COLORS.privacy}
              rightAccessory={
                <TactilePressable
                  onPress={() => removePrivacyZone(z.id)}
                  accessibilityLabel={`Delete ${z.name}`}
                  contentStyle={styles.deleteBtn}
                >
                  <TrashIcon size={16} color={colors.danger} />
                </TactilePressable>
              }
            />
          ))}
          <InsetRow
            title="App Update"
            subtitle={`KIP v${appVersion}`}
            icon={<UpdateIcon size={18} color="#FFFFFF" />}
            iconBg={KIP_ICON_BADGE_COLORS.updates}
            onPress={() => setShowUpdateModal(true)}
            rightAccessory={<KipBadge label="Check" tone="secondary" />}
          />
        </InsetGroupedSection>
      </ScrollView>

      <UpdateModal
        visible={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingBottom: KIP_SPACING.xl,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: KIP_RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitsSegment: {
    width: 124,
  },
});
