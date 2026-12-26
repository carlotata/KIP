import React, { useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AIModelSpec, AIModelStatus } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import { KipTopoBackdrop } from '../../src/components/KipTopoBackdrop';
import { KipMascot } from '../../src/components/KipMascot';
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
import { KipBadge, SegmentedControl, TactilePressable } from '../../src/components/KipUI';
import { KipLensHeader, SetupPanel, SetupRow } from '../../src/components/KipPanels';
import {
  cancelGgufDownload,
  deleteGgufModel,
  downloadGgufModel,
  getSharedLocalAiEngine,
  scanInstalledModels,
} from '../../src/features/ai/modelManager';
import { removeOfflineMapPack } from '../../src/features/offline-regions/mapPackDownloader';
import { useUpdatePrompt } from '../../src/features/updates/updatePrompt';
import {
  getNotificationPermissionStatus,
  notifyDownloadVerified,
  requestNotificationPermission,
  type NotificationPermState,
} from '../../src/services/notifications';
import { getCurrentAppVersion } from '../../src/services/appUpdater';

const KIP_FAVICON = require('../../assets/kip/favicon.png');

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

/**
 * Packs & setup screen, built like the landing page: a dark handheld bezel,
 * mono kickers (01 / MAPS), and flat cartridge panels with a 3px base shadow.
 */
export default function ProfileScreen() {
  const { colors } = useKipTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [aiStatusNote, setAiStatusNote] = useState<string | null>(null);
  const [notifPerm, setNotifPerm] = useState<NotificationPermState>('undetermined');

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
  const openUpdatePrompt = useUpdatePrompt((s) => s.open);

  useEffect(() => {
    void scanInstalledModels(aiModels).then(async (scanned) => {
      // Never clobber an active in-progress download when returning to this tab
      const merged = scanned.map((m) => {
        const live = useKipStore.getState().aiModels.find((x) => x.id === m.id);
        return live?.status === 'downloading' ? live : m;
      });
      setAiModels(merged);
      // Auto-load the single model if already downloaded on disk
      const installed = merged.find((m) => m.status === 'installed' && m.localPath);
      if (installed) {
        try {
          await getSharedLocalAiEngine().loadModel(installed);
          updateAiModel(installed.id, { status: 'loaded' });
          setLoadedAiModel(installed.id);
        } catch {
          // Keep as installed if memory is tight
        }
      }
    });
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
      Alert.alert(
        model.name,
        'Choose an action for this on-device AI model.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Unload',
            onPress: () => {
              void (async () => {
                await getSharedLocalAiEngine().unload();
                updateAiModel(model.id, { status: 'installed' });
                setLoadedAiModel(null);
              })();
            },
          },
          {
            text: 'Delete (Free ~2 GB)',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                await deleteGgufModel(model);
                updateAiModel(model.id, {
                  status: 'available',
                  localPath: null,
                  downloadedBytes: 0,
                });
                setLoadedAiModel(null);
                setAiStatusNote('Model deleted from device.');
              })();
            },
          },
        ],
      );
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
      const downloadedModel: AIModelSpec = {
        ...model,
        status: 'installed',
        localPath: res.localPath,
        downloadedBytes: model.fileSizeBytes,
      };
      updateAiModel(model.id, {
        status: 'installed',
        localPath: res.localPath,
        downloadedBytes: model.fileSizeBytes,
      });
      void notifyDownloadVerified(model.name);
      // Auto-load immediately once download completes
      try {
        setAiStatusNote(`Loading ${model.name}...`);
        await getSharedLocalAiEngine().loadModel(downloadedModel);
        updateAiModel(model.id, { status: 'loaded' });
        setLoadedAiModel(model.id);
        setAiStatusNote(`${model.name} is ready.`);
      } catch (err) {
        setAiStatusNote(
          err instanceof Error
            ? `Downloaded, but could not auto-load: ${err.message}`
            : 'Downloaded. Tap to load.',
        );
      }
    } else {
      updateAiModel(model.id, { status: 'failed', downloadedBytes: 0 });
      setAiStatusNote(res.error ?? 'Download failed.');
    }
  };

  const handleDeleteRegion = (regionId: string) => {
    const target = offlineRegions.find((r) => r.id === regionId);
    Alert.alert(
      'Delete Offline Map?',
      `Remove "${target?.name ?? 'this area'}" from your device? You will need internet to download it again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              if (target) {
                await removeOfflineMapPack(target);
              }
              removeOfflineRegion(regionId);
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            })();
          },
        },
      ],
    );
  };

  const handleAddPrivacyZone = () => {
    if (!currentLocation) {
      Alert.alert(
        'GPS Lock Required',
        'Open the Map tab and wait for your GPS location before adding a privacy zone.',
      );
      return;
    }
    const now = Date.now();
    addPrivacyZone({
      id: `pz_${now}`,
      userId: null,
      name: `Zone ${privacyZones.length + 1}`,
      centerLat: currentLocation.latitude,
      centerLng: currentLocation.longitude,
      radiusMeters: 300,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const appVersion = getCurrentAppVersion();
  const readyRegions = offlineRegions.filter((r) => r.navigationReady).length;
  const loadedModels = aiModels.filter(
    (m) => m.status === 'installed' || m.status === 'loaded',
  ).length;
  const totalMapMb = Math.round(
    offlineRegions.reduce((sum, r) => sum + (r.totalBytes || 0), 0) / 1_000_000,
  );
  const totalAiGb = (
    aiModels
      .filter((m) => m.status === 'installed' || m.status === 'loaded')
      .reduce((sum, m) => sum + (m.fileSizeBytes || 0), 0) / 1_000_000_000
  ).toFixed(1);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <KipTopoBackdrop />
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top + 12, 18),
            paddingBottom: Math.max(insets.bottom, 20) + KIP_SPACING.xl,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Compact, uncluttered header */}
        <View style={styles.compactHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[KIP_TYPOGRAPHY.title1, { color: colors.text }]}>
              Packs
            </Text>
            <Text
              style={[
                KIP_TYPOGRAPHY.footnote,
                KIP_TABULAR_NUMS,
                { color: colors.textSecondary, marginTop: 2 },
              ]}
            >
              {readyRegions} map{readyRegions === 1 ? '' : 's'} ({totalMapMb} MB) ·{' '}
              {loadedModels > 0 ? `AI ${totalAiGb} GB` : 'No AI'} · v{appVersion}
            </Text>
          </View>
          <TactilePressable
            onPress={openUpdatePrompt}
            haptic="light"
            accessibilityLabel="Check for app updates"
            contentStyle={[
              styles.updateChip,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <UpdateIcon size={15} color={colors.primary} />
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.text }]}>
              Update
            </Text>
          </TactilePressable>
        </View>

        <SetupPanel
          kicker="OFFLINE MAPS"
          title="Downloaded Areas"
          actionLabel="+ ADD"
          onAction={() => router.push('/onboarding')}
        >
          {offlineRegions.length === 0 ? (
            <SetupRow
              title="Download your first area"
              subtitle="Frame any city or barangay to use offline"
              icon={<FrameAreaIcon size={16} color={colors.primary} />}
              onPress={() => router.push('/onboarding')}
            />
          ) : (
            offlineRegions.map((region) => (
              <SetupRow
                key={region.id}
                title={region.name}
                subtitle={`${(region.totalBytes / 1_000_000).toFixed(1)} MB`}
                icon={<DownloadIcon size={16} color={colors.primary} />}
                accessory={
                  <View style={styles.rowAccessory}>
                    <KipBadge
                      label={region.navigationReady ? 'Ready' : 'Incomplete'}
                      tone={region.navigationReady ? 'success' : 'accent'}
                    />
                    <TactilePressable
                      onPress={() => void handleDeleteRegion(region.id)}
                      accessibilityLabel={`Remove ${region.name}`}
                      contentStyle={styles.deleteBtn}
                    >
                      <TrashIcon size={15} color={colors.danger} />
                    </TactilePressable>
                  </View>
                }
              />
            ))
          )}
          <SetupRow
            title="Saved Places"
            subtitle="Home, work, and pinned spots"
            icon={<PinIcon size={16} color={colors.primary} />}
            last
            onPress={() => router.push('/(tabs)/explore')}
          />
        </SetupPanel>

        <SetupPanel
          kicker="ON-DEVICE AI"
          title="Offline Guide Model"
          footer={aiStatusNote ?? undefined}
        >
          {aiModels.map((m, index) => {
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
              <SetupRow
                key={m.id}
                title={m.name}
                subtitle={`${(m.fileSizeBytes / 1_000_000).toFixed(0)} MB · Auto-loads after download`}
                icon={<CpuIcon size={16} color={colors.primary} />}
                last={index === aiModels.length - 1}
                onPress={() => void handleModelPress(m)}
                accessory={<KipBadge label={badgeLabel} tone={badge.tone} />}
              />
            );
          })}
        </SetupPanel>

        <SetupPanel kicker="PREFERENCES" title="Settings & Privacy">
          <SetupRow
            title="Distance units"
            subtitle="Maps, routes, and trip timer"
            icon={<SettingsIcon size={16} color={colors.primary} />}
            accessory={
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
          <SetupRow
            title="Local alerts"
            subtitle={notifPerm === 'granted' ? 'Enabled' : 'Tap to allow'}
            icon={<BellIcon size={16} color={colors.primary} />}
            onPress={() => void handleEnableNotifications()}
            accessory={
              <KipBadge
                label={notifPerm === 'granted' ? 'On' : 'Allow'}
                tone={notifPerm === 'granted' ? 'success' : 'neutral'}
              />
            }
          />
          <SetupRow
            title="Add 300 m privacy zone"
            subtitle={
              privacyZones.length === 0
                ? 'Mask start/end near home or work'
                : `${privacyZones.length} active zone${privacyZones.length === 1 ? '' : 's'}`
            }
            icon={<PlusIcon size={16} color={colors.primary} />}
            onPress={handleAddPrivacyZone}
            last={privacyZones.length === 0}
          />
          {privacyZones.map((z, index) => (
            <SetupRow
              key={z.id}
              title={z.name}
              subtitle={`${z.centerLat.toFixed(3)}, ${z.centerLng.toFixed(3)}`}
              icon={<ShieldIcon size={16} color={colors.primary} />}
              last={index === privacyZones.length - 1}
              accessory={
                <TactilePressable
                  onPress={() => removePrivacyZone(z.id)}
                  accessibilityLabel={`Delete ${z.name}`}
                  contentStyle={styles.deleteBtn}
                >
                  <TrashIcon size={15} color={colors.danger} />
                </TactilePressable>
              }
            />
          ))}
        </SetupPanel>

        <SetupPanel kicker="LEGAL" title="Terms & Safety">
          <SetupRow
            title="Terms of Service"
            subtitle="Rules for using KIP"
            icon={<ShieldIcon size={16} color={colors.primary} />}
            onPress={() => router.push('/legal?doc=terms')}
          />
          <SetupRow
            title="Privacy Policy"
            subtitle="What stays on your device"
            icon={<ShieldIcon size={16} color={colors.primary} />}
            onPress={() => router.push('/legal?doc=privacy')}
          />
          <SetupRow
            title="Safety Disclaimer"
            subtitle="GPS, map data and route limits"
            icon={<ShieldIcon size={16} color={colors.primary} />}
            onPress={() => router.push('/legal?doc=safety')}
            last
          />
        </SetupPanel>

        <Text style={[styles.footerMono, { color: colors.textSecondary }]}>
          KIP — KNOWLEDGEABLE INTELLIGENT PATHFINDER
        </Text>
        <Text style={[styles.footerMono, { color: colors.textTertiary }]}>
          MAP DATA © OPENSTREETMAP CONTRIBUTORS
        </Text>
      </ScrollView>
    </View>
  );
}


const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: KIP_SPACING.lg,
    gap: KIP_SPACING.md,
  },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: KIP_SPACING.md,
    paddingVertical: KIP_SPACING.xs,
  },
  updateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: KIP_SPACING.md,
    paddingVertical: 8,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
  },
  brandFavicon: {
    width: 26,
    height: 26,
    borderRadius: 7,
    opacity: 0.85,
  },
  rowAccessory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: KIP_RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitsSegment: {
    width: 116,
  },
  footerMono: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.9,
    textAlign: 'center',
  },
});
