import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';

const CATEGORIES = ['Trailheads', 'Parks', 'Water', 'Transit', 'Saved'] as const;

export default function ExploreScreen() {
  const { colors } = useKipTheme();
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Saved');
  const isOffline = useKipStore((s) => s.isOffline);
  const savedPlaces = useKipStore((s) => s.savedPlaces);
  const offlineRegions = useKipStore((s) => s.offlineRegions);

  const searchReadyRegions = useMemo(
    () => offlineRegions.filter((r) => r.searchReady),
    [offlineRegions],
  );

  const filteredSaved = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return savedPlaces;
    return savedPlaces.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.address?.toLowerCase().includes(q) ?? false) ||
        p.label.toLowerCase().includes(q),
    );
  }, [query, savedPlaces]);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search offline places & saved destinations..."
        placeholderTextColor={colors.textMuted}
        style={[
          styles.input,
          { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
        ]}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <Pressable
              key={cat}
              onPress={() => setSelectedCategory(cat)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.secondary : colors.surface,
                  borderColor: active ? colors.secondary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  { color: active ? colors.textInverse : colors.text },
                ]}
              >
                {cat}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>Offline Search Index Status</Text>
        <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, marginTop: 4 }]}>
          {searchReadyRegions.length > 0
            ? `Searching ${searchReadyRegions.length} locally indexed region(s). Results work without internet.`
            : isOffline
              ? 'You are offline and no regional search index is downloaded. Only locally saved places are searchable.'
              : 'No regional offline search index downloaded yet. Download a region search index in Profile to search places offline.'}
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>
          Locally Available Places ({filteredSaved.length})
        </Text>
        {filteredSaved.length === 0 ? (
          <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, marginTop: 6 }]}>
            No matching saved places found on this device.
          </Text>
        ) : (
          filteredSaved.map((place) => (
            <View
              key={place.id}
              style={[styles.placeItem, { borderTopColor: colors.border }]}
            >
              <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>{place.name}</Text>
              <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.secondary }]}>
                Available Offline · {place.label}
              </Text>
              <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>
                {place.latitude.toFixed(5)}, {place.longitude.toFixed(5)}
              </Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: KIP_SPACING.lg, gap: KIP_SPACING.md },
  input: {
    borderWidth: 1,
    borderRadius: KIP_RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  chips: { gap: KIP_SPACING.sm },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
  },
  card: {
    padding: KIP_SPACING.lg,
    borderRadius: KIP_RADII.lg,
    borderWidth: 1,
  },
  placeItem: {
    marginTop: KIP_SPACING.md,
    paddingTop: KIP_SPACING.sm,
    borderTopWidth: 1,
    gap: 2,
  },
});
