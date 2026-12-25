import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import { KipMascot } from '../../src/components/KipMascot';

export default function ProfileScreen() {
  const { colors } = useKipTheme();
  const user = useKipStore((s) => s.user);
  const settings = useKipStore((s) => s.settings);
  const updateSettings = useKipStore((s) => s.updateSettings);
  const aiModels = useKipStore((s) => s.aiModels);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const privacyZones = useKipStore((s) => s.privacyZones);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      {/* Account & Guest Mode Card */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.row}>
          <KipMascot state="idle" size={56} />
          <View style={{ flex: 1 }}>
            <Text style={[KIP_TYPOGRAPHY.h2, { color: colors.text }]}>{user.displayName}</Text>
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.secondary }]}>
              {user.isGuest ? 'Guest Mode · Local-Only Storage' : `@${user.username}`}
            </Text>
          </View>
        </View>
        <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, marginTop: 10 }]}>
          {user.isGuest
            ? 'All maps, GPS activities, and local AI work without an account. Creating an account later safely migrates your local journeys.'
            : 'Cloud sync is optional and never overrides newer local data.'}
        </Text>
      </View>

      {/* Offline Regions Storage */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>
          Offline Regions ({offlineRegions.length})
        </Text>
        <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, marginTop: 4 }]}>
          Each region tracks map tiles, routing graphs, and search indexes independently with SHA-256 verification.
        </Text>
      </View>

      {/* On-Device AI Models */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>On-Device AI Models (GGUF)</Text>
        {aiModels.map((m) => (
          <View key={m.id} style={[styles.modelRow, { borderTopColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[KIP_TYPOGRAPHY.body, { color: colors.text, fontWeight: '600' }]}>
                {m.name}
              </Text>
              <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>
                {(m.fileSizeBytes / 1_000_000).toFixed(0)} MB · Min {Math.round(m.minRamMb / 1024)} GB RAM · {m.license}
              </Text>
            </View>
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.secondary }]}>{m.status}</Text>
          </View>
        ))}
      </View>

      {/* Privacy & Appearance Settings */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>Privacy & Preferences</Text>
        <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted, marginTop: 4 }]}>
          Default Activity Visibility: {settings.defaultActivityVisibility} · Privacy Zones: {privacyZones.length}
        </Text>

        <View style={styles.toggleRow}>
          <Pressable
            onPress={() =>
              updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
            }
            style={[styles.toggleBtn, { borderColor: colors.border }]}
          >
            <Text style={{ color: colors.text }}>Theme: {settings.theme}</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              updateSettings({ units: settings.units === 'metric' ? 'imperial' : 'metric' })
            }
            style={[styles.toggleBtn, { borderColor: colors.border }]}
          >
            <Text style={{ color: colors.text }}>Units: {settings.units}</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: KIP_SPACING.lg, gap: KIP_SPACING.md },
  card: {
    padding: KIP_SPACING.lg,
    borderRadius: KIP_RADII.lg,
    borderWidth: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: KIP_SPACING.md },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: KIP_SPACING.md,
    paddingTop: KIP_SPACING.sm,
    borderTopWidth: 1,
    gap: KIP_SPACING.sm,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: KIP_SPACING.sm,
    marginTop: KIP_SPACING.md,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: KIP_RADII.md,
    borderWidth: 1,
    alignItems: 'center',
  },
});
