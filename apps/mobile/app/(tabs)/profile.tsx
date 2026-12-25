import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import { KipMascot } from '../../src/components/KipMascot';
import {
  CpuIcon,
  DownloadIcon,
  ShieldIcon,
} from '../../src/components/KipIcons';
import { KipBadge, KipCard, SectionHeader } from '../../src/components/KipUI';

export default function ProfileScreen() {
  const { colors } = useKipTheme();
  const user = useKipStore((s) => s.user);
  const settings = useKipStore((s) => s.settings);
  const updateSettings = useKipStore((s) => s.updateSettings);
  const aiModels = useKipStore((s) => s.aiModels);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const privacyZones = useKipStore((s) => s.privacyZones);
  const addPrivacyZone = useKipStore((s) => s.addPrivacyZone);
  const currentLocation = useKipStore((s) => s.currentLocation);

  const handleAddHomePrivacyZone = () => {
    const now = Date.now();
    addPrivacyZone({
      id: `pz_${now}`,
      userId: user.isGuest ? null : user.id,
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

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      {/* Profile Identity Card */}
      <KipCard elevated>
        <View style={styles.row}>
          <KipMascot state="idle" size={60} />
          <View style={{ flex: 1 }}>
            <Text style={[KIP_TYPOGRAPHY.h2, { color: colors.text }]}>{user.displayName}</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
              <KipBadge
                label={user.isGuest ? 'Guest Mode' : `@${user.username}`}
                tone="secondary"
              />
              <KipBadge label="Local-First" tone="neutral" />
            </View>
          </View>
        </View>
        <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, marginTop: 12 }]}>
          {user.isGuest
            ? 'Core maps, GPS tracking, and local AI work without an account. Creating an account later safely migrates all local journeys.'
            : 'Connected to KIP Cloud Sync. Newer local edits always take precedence.'}
        </Text>
      </KipCard>

      {/* Offline Regions */}
      <KipCard>
        <SectionHeader
          title={`Offline Regions (${offlineRegions.length})`}
          subtitle="Map tiles & routing graphs verified independently with SHA-256"
        />
        <View style={[styles.infoBanner, { backgroundColor: colors.surfaceElevated }]}>
          <DownloadIcon size={18} color={colors.secondary} />
          <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted, flex: 1 }]}>
            {offlineRegions.length === 0
              ? 'No regions downloaded yet. Configure EXPO_PUBLIC_OFFLINE_MANIFEST_URL to download licensed regional packs.'
              : `${offlineRegions.filter((r) => r.navigationReady).length} navigation-ready region(s).`}
          </Text>
        </View>
      </KipCard>

      {/* On-Device AI Models */}
      <KipCard>
        <SectionHeader
          title="On-Device AI Models (GGUF)"
          subtitle="Quantized for consumer Android & iOS RAM budgets"
        />
        {aiModels.map((m) => (
          <View key={m.id} style={[styles.modelRow, { borderTopColor: colors.border }]}>
            <View style={[styles.iconBox, { backgroundColor: colors.surfaceElevated }]}>
              <CpuIcon size={16} color={colors.secondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[KIP_TYPOGRAPHY.body, { color: colors.text, fontWeight: '600' }]}>
                {m.name}
              </Text>
              <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>
                {(m.fileSizeBytes / 1_000_000).toFixed(0)} MB · Min {Math.round(m.minRamMb / 1024)} GB RAM · {m.license}
              </Text>
            </View>
            <KipBadge label={m.status} tone="neutral" />
          </View>
        ))}
      </KipCard>

      {/* Privacy Zones */}
      <KipCard>
        <SectionHeader
          title={`Privacy Zones (${privacyZones.length})`}
          subtitle="Automatically trims start/end coordinates before sharing"
          actionLabel="+ Add 300m Zone"
          onAction={handleAddHomePrivacyZone}
        />
        {privacyZones.length === 0 ? (
          <View style={[styles.infoBanner, { backgroundColor: colors.surfaceElevated }]}>
            <ShieldIcon size={18} color={colors.accent} />
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted, flex: 1 }]}>
              No privacy zones set. Add a 300m zone around home or work to protect your start/end points.
            </Text>
          </View>
        ) : (
          privacyZones.map((z) => (
            <View key={z.id} style={[styles.modelRow, { borderTopColor: colors.border }]}>
              <ShieldIcon size={16} color={colors.secondary} />
              <View style={{ flex: 1 }}>
                <Text style={[KIP_TYPOGRAPHY.body, { color: colors.text, fontWeight: '600' }]}>
                  {z.name}
                </Text>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>
                  {z.radiusMeters}m radius · {z.centerLat.toFixed(4)}, {z.centerLng.toFixed(4)}
                </Text>
              </View>
              <KipBadge label={z.enabled ? 'Active' : 'Off'} tone="secondary" />
            </View>
          ))
        )}
      </KipCard>

      {/* Preferences */}
      <KipCard>
        <SectionHeader title="Preferences" />
        <View style={styles.toggleRow}>
          <Pressable
            onPress={() => {
              updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
              void Haptics.selectionAsync();
            }}
            style={[
              styles.toggleBtn,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
            ]}
          >
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>THEME</Text>
            <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text, marginTop: 2 }]}>
              {settings.theme === 'dark' ? 'Dark' : 'Light'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              updateSettings({ units: settings.units === 'metric' ? 'imperial' : 'metric' });
              void Haptics.selectionAsync();
            }}
            style={[
              styles.toggleBtn,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
            ]}
          >
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>UNITS</Text>
            <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text, marginTop: 2 }]}>
              {settings.units === 'metric' ? 'Metric (km)' : 'Imperial (mi)'}
            </Text>
          </Pressable>
        </View>
      </KipCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: KIP_SPACING.lg, gap: KIP_SPACING.md, paddingBottom: 32 },
  row: { flexDirection: 'row', alignItems: 'center', gap: KIP_SPACING.md },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: KIP_SPACING.md,
    borderRadius: KIP_RADII.md,
  },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 10,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleRow: { flexDirection: 'row', gap: KIP_SPACING.sm },
  toggleBtn: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: KIP_RADII.md,
    borderWidth: 1,
  },
});
