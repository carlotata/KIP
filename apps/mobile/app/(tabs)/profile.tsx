import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AIModelSpec, AIModelStatus } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_RADII,
  KIP_SPACING,
  KIP_TAB_BAR_CLEARANCE,
  KIP_TABULAR_NUMS,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import { KipDialogModal, type KipDialogAction } from '../../src/components/KipUI';
import {
  BellIcon,
  CpuIcon,
  DownloadIcon,
  FrameAreaIcon,
  SettingsIcon,
  ShieldIcon,
  TrashIcon,
  UpdateIcon,
} from '../../src/components/KipIcons';
import { KipBadge, SegmentedControl, TactilePressable } from '../../src/components/KipUI';
import { SetupPanel, SetupRow } from '../../src/components/KipPanels';
import {
  autoLoadInstalledModel,
  cancelGgufDownload,
  deleteGgufModel,
  downloadGgufModel,
  getSharedLocalAiEngine,
} from '../../src/features/ai/modelManager';
import {
  getRoutingGraphTypeForRegion,
  removeOfflineMapPack,
} from '../../src/features/offline-regions/mapPackDownloader';
import {
  describeRoutingGraphType,
  isPackRouteReady,
  type RoutingGraphType,
} from '../../src/features/offline-regions/osmRoadGraph';
import {
  maybeOpenUpdatePrompt,
  useUpdatePrompt,
} from '../../src/features/updates/updatePrompt';
import {
  getNotificationPermissionStatus,
  notifyModelDownloadReady,
  requestNotificationPermission,
  type NotificationPermState,
} from '../../src/services/notifications';
import { getCurrentAppVersion } from '../../src/services/appUpdater';

function formatGraphBadge(
  navigationReady: boolean,
  graphType: RoutingGraphType | undefined,
): { label: string; tone: 'success' | 'accent' | 'danger' } {
  if (graphType === 'fallback_grid' || graphType === 'missing') {
    return { label: 'No routes', tone: 'danger' };
  }
  return isPackRouteReady(navigationReady, graphType)
    ? { label: 'Ready', tone: 'success' }
    : { label: 'Incomplete', tone: 'accent' };
}

function formatModelStatus(status: AIModelStatus): {
  label: string;
  tone: 'success' | 'accent' | 'danger' | 'neutral';
} {
  switch (status) {
    case 'loaded':
    case 'installed':
      return { label: 'Active', tone: 'success' };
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
 * Packs & setup screen. Plain trail-paper background like the Timer tab:
 * no guide-line backdrop, compact header, flat cartridge panels.
 */
export default function ProfileScreen() {
  const { colors } = useKipTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [aiStatusNote, setAiStatusNote] = useState<string | null>(null);
  const [dialogConfig, setDialogConfig] = useState<{
    kicker?: string;
    title: string;
    message?: string;
    actions: KipDialogAction[];
  } | null>(null);
  const [notifPerm, setNotifPerm] = useState<NotificationPermState>('undetermined');
  const [graphTypes, setGraphTypes] = useState<Record<string, RoutingGraphType>>({});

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
  const currentLocation = useKipStore((s) => s.currentLocation);
  const openUpdatePrompt = useUpdatePrompt((s) => s.open);
  const updateAvailable = useUpdatePrompt((s) => s.available);
  const updateVersion = useUpdatePrompt((s) => s.latestVersion);
  const updateChecked = useUpdatePrompt((s) => s.checked);

  useEffect(() => {
    void (async () => {
      // Keep any active download state while refreshing the model list.
      const live = useKipStore.getState().aiModels;
      const result = await autoLoadInstalledModel(live).catch(() => null);
      if (!result) return;
      const merged = result.models.map((m) => {
        const current = useKipStore.getState().aiModels.find((x) => x.id === m.id);
        return current?.status === 'downloading' ? current : m;
      });
      setAiModels(merged);
      if (result.loadedId) {
        updateAiModel(result.loadedId, { status: 'loaded' });
        setLoadedAiModel(result.loadedId);
      }
    })();
    void getNotificationPermissionStatus().then(setNotifPerm);
    // Check for updates as soon as this tab opens, so the Update chip is current.
    if (!useUpdatePrompt.getState().checked) {
      void maybeOpenUpdatePrompt();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const regionIdsKey = offlineRegions.map((r) => r.id).join('|');
  useEffect(() => {
    let cancelled = false;
    const regions = useKipStore.getState().offlineRegions;
    if (regions.length === 0) {
      setGraphTypes({});
      return;
    }
    void Promise.all(
      regions.map(async (r) => [r.id, await getRoutingGraphTypeForRegion(r.id)] as const),
    ).then((entries) => {
      if (!cancelled) setGraphTypes(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, [regionIdsKey]);

  const handleEnableNotifications = async () => {
    const granted = await requestNotificationPermission();
    setNotifPerm(granted ? 'granted' : 'denied');
  };

  const handleModelPress = async (model: AIModelSpec) => {
    setAiStatusNote(null);

    if (model.status === 'downloading') {
      await cancelGgufDownload(model.id);
      updateAiModel(model.id, { status: 'available', downloadedBytes: 0, localPath: null });
      return;
    }

    // The installed model is always active. There is no Unload/Deactivate
    // action; the only choice is to delete it to free space.
    if (model.status === 'loaded' || model.status === 'installed') {
      setDialogConfig({
        kicker: 'ON-DEVICE AI',
        title: model.name,
        message: 'This model is active and loads automatically. Delete it only to free space.',
        actions: [
          {
            label: 'Delete Model (Free Space)',
            variant: 'destructive',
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
          { label: 'Cancel', variant: 'secondary' },
        ],
      });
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
      void notifyModelDownloadReady(model.name);
      // Auto-load immediately once download completes.
      try {
        setAiStatusNote(`Loading ${model.name}...`);
        await getSharedLocalAiEngine().loadModel(downloadedModel);
        updateAiModel(model.id, { status: 'loaded' });
        setLoadedAiModel(model.id);
        setAiStatusNote(`${model.name} is active.`);
      } catch (err) {
        setAiStatusNote(
          err instanceof Error
            ? `Downloaded, but could not auto-load: ${err.message}`
            : 'Downloaded. It will load automatically on the next start.',
        );
      }
    } else {
      updateAiModel(model.id, { status: 'failed', downloadedBytes: 0 });
      setAiStatusNote(res.error ?? 'Download failed.');
    }
  };

  const handleDeleteRegion = (regionId: string) => {
    const target = offlineRegions.find((r) => r.id === regionId);
    setDialogConfig({
      kicker: 'OFFLINE MAPS',
      title: 'Delete Offline Map?',
      message: `Remove "${target?.name ?? 'this area'}" from your device? You will need internet to download it again.`,
      actions: [
        {
          label: 'Delete',
          variant: 'destructive',
          onPress: () => {
            void (async () => {
              if (target) {
                await removeOfflineMapPack(target);
              }
              removeOfflineRegion(regionId);
            })();
          },
        },
        { label: 'Cancel', variant: 'secondary' },
      ],
    });
  };

  const handleAddPrivacyZone = () => {
    if (!currentLocation) {
      setDialogConfig({
        kicker: 'GPS LOCK',
        title: 'GPS Lock Required',
        message:
          'Open the Map tab and wait for your GPS location before adding a privacy zone.',
        actions: [{ label: 'OK', variant: 'primary' }],
      });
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
  };

  const appVersion = getCurrentAppVersion();
  const readyRegions = offlineRegions.filter((r) =>
    isPackRouteReady(r.navigationReady, graphTypes[r.id]),
  ).length;
  const hasNoRoadPacks = offlineRegions.some((r) => {
    const type = graphTypes[r.id];
    return type === 'fallback_grid' || type === 'missing';
  });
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

  const updateLabel = updateAvailable
    ? updateVersion === 'instant'
      ? 'Update ready'
      : updateVersion
        ? `Update v${updateVersion}`
        : 'Update'
    : 'Update';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top + 12, 18),
            paddingBottom: Math.max(insets.bottom, 20) + KIP_SPACING.xl + KIP_TAB_BAR_CLEARANCE,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Compact header, same rhythm as the Timer tab */}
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
            onPress={() => {
              if (!updateChecked) void maybeOpenUpdatePrompt();
              openUpdatePrompt();
            }}
            accessibilityLabel={
              updateAvailable ? `Install ${updateLabel}` : 'Check for app updates'
            }
            contentStyle={[
              styles.updateChip,
              {
                backgroundColor: updateAvailable
                  ? colors.primaryContainer
                  : colors.surface,
                borderColor: updateAvailable ? colors.primary : colors.border,
              },
            ]}
          >
            <UpdateIcon size={15} color={colors.primary} />
            <Text
              style={[
                KIP_TYPOGRAPHY.caption,
                { color: updateAvailable ? colors.onPrimaryContainer : colors.text },
              ]}
            >
              {updateLabel}
            </Text>
            {updateAvailable ? (
              <View style={[styles.updateDot, { backgroundColor: colors.accent }]} />
            ) : null}
          </TactilePressable>
        </View>

        <SetupPanel
          kicker="OFFLINE MAPS"
          title="Downloaded Areas"
          actionLabel="+ ADD"
          onAction={() => router.push('/onboarding')}
          footer={
            hasNoRoadPacks
              ? "Packs that show 'Rough estimates' or 'No road data' cannot route on real roads. Delete them and download again with internet."
              : undefined
          }
        >
          {offlineRegions.length === 0 ? (
            <SetupRow
              title="Download your first area"
              subtitle="Frame any city or barangay to use offline"
              icon={<FrameAreaIcon size={16} color={colors.primary} />}
              last
              onPress={() => router.push('/onboarding')}
            />
          ) : (
            offlineRegions.map((region, index) => {
              const graphType = graphTypes[region.id];
              const badge = formatGraphBadge(region.navigationReady, graphType);
              return (
              <SetupRow
                key={region.id}
                title={region.name}
                subtitle={`${(region.totalBytes / 1_000_000).toFixed(1)} MB · ${
                  graphType
                    ? describeRoutingGraphType(graphType)
                    : 'Checking road data...'
                }`}
                icon={<DownloadIcon size={16} color={colors.primary} />}
                last={index === offlineRegions.length - 1}
                accessory={
                  <View style={styles.rowAccessory}>
                    <KipBadge label={badge.label} tone={badge.tone} />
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
              );
            })
          )}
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
            const badgeLabel = pct !== null ? `${pct}%` : badge.label;
            const active = m.status === 'loaded' || m.status === 'installed';
            return (
              <SetupRow
                key={m.id}
                title={m.name}
                subtitle={`${(m.fileSizeBytes / 1_000_000).toFixed(0)} MB · ${
                  active ? 'Always active · loads on start' : 'Auto-loads after download'
                }`}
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
            last
            accessory={
              <KipBadge
                label={notifPerm === 'granted' ? 'On' : 'Allow'}
                tone={notifPerm === 'granted' ? 'success' : 'neutral'}
              />
            }
          />
        </SetupPanel>

        <SetupPanel kicker="LEGAL" title="Terms & Safety">
          <SetupRow
            title="Terms, Privacy & Safety"
            subtitle="Offline data policy and GPS route limits"
            icon={<ShieldIcon size={16} color={colors.primary} />}
            onPress={() => router.push('/legal?doc=terms')}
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
      <KipDialogModal
        visible={Boolean(dialogConfig)}
        kicker={dialogConfig?.kicker}
        title={dialogConfig?.title ?? ''}
        message={dialogConfig?.message}
        actions={dialogConfig?.actions ?? []}
        onClose={() => setDialogConfig(null)}
      />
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
  updateDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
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
