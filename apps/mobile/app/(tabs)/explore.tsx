import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import {
  CheckCircleIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  WifiOffIcon,
} from '../../src/components/KipIcons';
import { KipBadge, KipCard, SectionHeader } from '../../src/components/KipUI';

const CATEGORIES = ['All', 'Favorite', 'Trailhead', 'Home', 'Work'] as const;

export default function ExploreScreen() {
  const { colors } = useKipTheme();
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');

  const isOffline = useKipStore((s) => s.isOffline);
  const currentLocation = useKipStore((s) => s.currentLocation);
  const savedPlaces = useKipStore((s) => s.savedPlaces);
  const addSavedPlace = useKipStore((s) => s.addSavedPlace);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const userId = useKipStore((s) => (s.user.isGuest ? null : s.user.id));

  const searchReadyRegions = useMemo(
    () => offlineRegions.filter((r) => r.searchReady),
    [offlineRegions],
  );

  const filteredSaved = useMemo(() => {
    const q = query.trim().toLowerCase();
    return savedPlaces.filter((p) => {
      const catMatch =
        selectedCategory === 'All' ||
        p.label.toLowerCase() === selectedCategory.toLowerCase();
      const textMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.address?.toLowerCase().includes(q) ?? false);
      return catMatch && textMatch;
    });
  }, [query, selectedCategory, savedPlaces]);

  const handleSaveNewPlace = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const now = Date.now();
    const lat = currentLocation?.latitude ?? 14.5995;
    const lng = currentLocation?.longitude ?? 120.9842;
    addSavedPlace({
      id: `place_${now}`,
      userId,
      name: trimmed,
      label: selectedCategory === 'Trailhead' ? 'trailhead' : 'favorite',
      latitude: lat,
      longitude: lng,
      address: currentLocation
        ? `Captured at ${lat.toFixed(5)}, ${lng.toFixed(5)}`
        : 'Manual offline pin',
      notes: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    setNewName('');
    setShowAddForm(false);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      {/* Search Bar */}
      <View
        style={[
          styles.searchBox,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <SearchIcon size={18} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search offline places & trailheads..."
          placeholderTextColor={colors.textMuted}
          style={[styles.searchInput, { color: colors.text }]}
        />
      </View>

      {/* Category Chips */}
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
                  { color: active ? colors.textInverse : colors.text, fontWeight: '600' },
                ]}
              >
                {cat}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Offline Search Index Status */}
      <KipCard>
        <View style={styles.statusHeader}>
          <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text, flex: 1 }]}>
            Offline Search Index
          </Text>
          <KipBadge
            label={searchReadyRegions.length > 0 ? 'Indexed' : isOffline ? 'Saved Only' : 'Not Downloaded'}
            tone={searchReadyRegions.length > 0 ? 'secondary' : 'accent'}
            icon={
              searchReadyRegions.length > 0 ? (
                <CheckCircleIcon size={13} color={colors.secondary} />
              ) : (
                <WifiOffIcon size={13} color={colors.accent} />
              )
            }
          />
        </View>
        <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, marginTop: 6 }]}>
          {searchReadyRegions.length > 0
            ? `Searching ${searchReadyRegions.length} local region index(es) without internet.`
            : 'Saved places work 100% offline. Download a regional search index in Profile to search POIs offline.'}
        </Text>
      </KipCard>

      {/* Add Offline Place Form */}
      {showAddForm ? (
        <KipCard elevated style={{ borderColor: colors.secondary }}>
          <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>Save Offline Place</Text>
          <TextInput
            value={newName}
            onChangeText={setNewName}
            placeholder="Place name (e.g. Summit Trailhead)"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.formInput,
              { color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
            ]}
          />
          <View style={styles.formActions}>
            <Pressable
              onPress={() => setShowAddForm(false)}
              style={[styles.secondaryBtn, { borderColor: colors.border }]}
            >
              <Text style={{ color: colors.textMuted, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleSaveNewPlace}
              style={[styles.primaryBtn, { backgroundColor: colors.secondary }]}
            >
              <Text style={{ color: colors.textInverse, fontWeight: '700' }}>Save Offline</Text>
            </Pressable>
          </View>
        </KipCard>
      ) : null}

      {/* Saved Places List */}
      <KipCard>
        <SectionHeader
          title={`Saved Offline Places (${filteredSaved.length})`}
          actionLabel="+ Add Place"
          onAction={() => setShowAddForm((v) => !v)}
        />
        {filteredSaved.length === 0 ? (
          <View style={styles.emptyRow}>
            <PinIcon size={24} color={colors.textMuted} />
            <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, textAlign: 'center' }]}>
              No saved places yet. Tap "+ Add Place" to store a destination locally for offline access.
            </Text>
          </View>
        ) : (
          filteredSaved.map((place) => (
            <View
              key={place.id}
              style={[styles.placeItem, { borderTopColor: colors.border }]}
            >
              <View style={[styles.pinCircle, { backgroundColor: colors.surfaceElevated }]}>
                <PinIcon size={16} color={colors.secondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[KIP_TYPOGRAPHY.body, { color: colors.text, fontWeight: '600' }]}>
                  {place.name}
                </Text>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>
                  {place.latitude.toFixed(5)}, {place.longitude.toFixed(5)}
                </Text>
              </View>
              <KipBadge label="Offline" tone="secondary" />
            </View>
          ))
        )}
      </KipCard>

      {!showAddForm ? (
        <Pressable
          onPress={() => setShowAddForm(true)}
          style={[styles.addFabBtn, { backgroundColor: colors.secondary }]}
        >
          <PlusIcon size={18} color={colors.textInverse} />
          <Text style={{ color: colors.textInverse, fontWeight: '700', fontSize: 15 }}>
            Save Current / Custom Place Offline
          </Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: KIP_SPACING.lg, gap: KIP_SPACING.md, paddingBottom: 32 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: KIP_RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 2 },
  chips: { gap: KIP_SPACING.sm },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
  },
  statusHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  formInput: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: KIP_RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  formActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: KIP_RADII.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  primaryBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: KIP_RADII.md,
    alignItems: 'center',
  },
  emptyRow: { alignItems: 'center', gap: 8, paddingVertical: 20 },
  placeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  pinCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addFabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: KIP_RADII.md,
  },
});
