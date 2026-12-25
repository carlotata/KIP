import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import type { SavedPlace } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_HAIRLINE,
  KIP_ICON_BADGE_COLORS,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TOUCH_TARGET,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import {
  CheckCircleIcon,
  CloseIcon,
  GpsIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  WifiOffIcon,
} from '../../src/components/KipIcons';
import {
  InsetGroupedSection,
  InsetRow,
  KipBadge,
  LargeTitleHeader,
  SheetGrabber,
  TactileButton,
  TactilePressable,
} from '../../src/components/KipUI';

const CATEGORIES = ['All', 'Favorite', 'Trailhead', 'Home', 'Work'] as const;
const SAVE_LABELS: Array<{ label: string; value: SavedPlace['label'] }> = [
  { label: 'Favorite', value: 'favorite' },
  { label: 'Trailhead', value: 'trailhead' },
  { label: 'Home', value: 'home' },
  { label: 'Work', value: 'work' },
];

export default function ExploreScreen() {
  const { colors, isDark } = useKipTheme();
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newLabel, setNewLabel] = useState<SavedPlace['label']>('favorite');
  const [capturingGps, setCapturingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);

  const isOffline = useKipStore((s) => s.isOffline);
  const currentLocation = useKipStore((s) => s.currentLocation);
  const setCurrentLocation = useKipStore((s) => s.setCurrentLocation);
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

  const handleOpenAddSheet = () => {
    setGpsStatusMsg(null);
    if (selectedCategory !== 'All') {
      const normalized = selectedCategory.toLowerCase() as SavedPlace['label'];
      setNewLabel(normalized);
    }
    setShowAddForm((prev) => !prev);
  };

  const handleCaptureGps = async () => {
    setGpsStatusMsg(null);
    setCapturingGps(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsStatusMsg('Location permission denied. Using fallback pin coordinates.');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCurrentLocation(
        { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
        pos.coords.accuracy ?? 15,
      );
      setGpsStatusMsg(
        `GPS locked (±${Math.round(pos.coords.accuracy ?? 15)}m)`,
      );
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (err) {
      setGpsStatusMsg(
        err instanceof Error ? err.message : 'Unable to capture GPS fix.',
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } finally {
      setCapturingGps(false);
    }
  };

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
      label: newLabel,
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
    setGpsStatusMsg(null);
    setShowAddForm(false);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const getBadgeColorForPlace = (label: SavedPlace['label']) => {
    if (label === 'trailhead') return KIP_ICON_BADGE_COLORS.ai;
    if (label === 'home') return KIP_ICON_BADGE_COLORS.maps;
    if (label === 'work') return KIP_ICON_BADGE_COLORS.sync;
    return KIP_ICON_BADGE_COLORS.explore;
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <LargeTitleHeader
          title="Explore"
          subtitle={
            isOffline
              ? 'Offline discovery & saved pins'
              : `${savedPlaces.length} saved offline place${savedPlaces.length === 1 ? '' : 's'}`
          }
          rightActionIcon={
            showAddForm ? (
              <CloseIcon size={18} color={colors.text} />
            ) : (
              <PlusIcon size={20} color={colors.tint} />
            )
          }
          rightActionAccessibilityLabel={
            showAddForm ? 'Close save place form' : 'Save a new offline place'
          }
          onRightAction={handleOpenAddSheet}
        />

        {/* iOS-Style Rounded Search Bar with Clear Button */}
        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: isDark ? 'transparent' : colors.separator,
              borderWidth: isDark ? 0 : KIP_HAIRLINE,
            },
          ]}
        >
          <SearchIcon size={18} color={colors.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search places, trailheads, or pins"
            placeholderTextColor={colors.textTertiary}
            returnKeyType="search"
            accessibilityLabel="Search saved places and trailheads"
            style={[KIP_TYPOGRAPHY.body, styles.searchInput, { color: colors.text }]}
          />
          {query.length > 0 ? (
            <TactilePressable
              onPress={() => setQuery('')}
              haptic="light"
              accessibilityRole="button"
              accessibilityLabel="Clear search text"
              contentStyle={styles.clearBtn}
            >
              <View
                style={[
                  styles.clearCircle,
                  { backgroundColor: colors.textTertiary },
                ]}
              >
                <CloseIcon size={12} color={colors.textInverse} strokeWidth={2.4} />
              </View>
            </TactilePressable>
          ) : null}
        </View>

        {/* Pill Category Filter Bar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryBar}
          accessibilityRole="tablist"
        >
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <TactilePressable
                key={cat}
                onPress={() => setSelectedCategory(cat)}
                haptic="selection"
                scaleTo={0.96}
                accessibilityRole="tab"
                accessibilityLabel={`Filter by ${cat}`}
                accessibilityState={{ selected: active }}
                contentStyle={[
                  styles.categoryPill,
                  {
                    backgroundColor: active ? colors.tint : colors.surface,
                    borderColor: active
                      ? colors.tint
                      : isDark
                        ? 'transparent'
                        : colors.separator,
                    borderWidth: active || !isDark ? KIP_HAIRLINE : 0,
                  },
                ]}
              >
                <Text
                  style={[
                    KIP_TYPOGRAPHY.subhead,
                    {
                      color: active ? colors.textInverse : colors.text,
                      fontWeight: '600',
                    },
                  ]}
                  maxFontSizeMultiplier={1.25}
                >
                  {cat}
                </Text>
              </TactilePressable>
            );
          })}
        </ScrollView>

        {/* Smooth Inline Save Place Sheet */}
        {showAddForm ? (
          <View
            style={[
              styles.inlineSheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.separator,
                borderWidth: KIP_HAIRLINE,
              },
            ]}
          >
            <SheetGrabber style={styles.inlineSheetGrabber} />
            <Text
              accessibilityRole="header"
              style={[KIP_TYPOGRAPHY.headline, { color: colors.text }]}
            >
              Save Offline Place
            </Text>
            <Text
              style={[
                KIP_TYPOGRAPHY.subhead,
                { color: colors.textSecondary, marginTop: 2 },
              ]}
            >
              Stored locally in SQLite for zero-signal access.
            </Text>

            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Place name (e.g. Summit Trailhead)"
              placeholderTextColor={colors.textTertiary}
              returnKeyType="done"
              onSubmitEditing={handleSaveNewPlace}
              accessibilityLabel="New offline place name"
              style={[
                KIP_TYPOGRAPHY.body,
                styles.sheetInput,
                {
                  color: colors.text,
                  backgroundColor: colors.surfaceElevated,
                },
              ]}
            />

            {/* Label Selector Pills */}
            <View style={styles.labelPickerRow}>
              {SAVE_LABELS.map((item) => {
                const selected = newLabel === item.value;
                return (
                  <TactilePressable
                    key={item.value}
                    onPress={() => setNewLabel(item.value)}
                    haptic="selection"
                    accessibilityRole="radio"
                    accessibilityLabel={`Label ${item.label}`}
                    accessibilityState={{ selected }}
                    contentStyle={[
                      styles.labelPill,
                      {
                        backgroundColor: selected
                          ? colors.tintMuted
                          : colors.surfaceElevated,
                        borderColor: selected ? colors.tint : 'transparent',
                        borderWidth: selected ? KIP_HAIRLINE : 0,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        KIP_TYPOGRAPHY.footnote,
                        {
                          color: selected ? colors.tint : colors.textSecondary,
                          fontWeight: '600',
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </TactilePressable>
                );
              })}
            </View>

            {/* Real GPS Capture Row */}
            <View
              style={[
                styles.gpsCaptureRow,
                { backgroundColor: colors.surfaceElevated },
              ]}
            >
              <GpsIcon size={16} color={colors.tint} />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    KIP_TYPOGRAPHY.footnote,
                    KIP_TABULAR_NUMS,
                    { color: colors.text },
                  ]}
                >
                  {currentLocation
                    ? `${currentLocation.latitude.toFixed(5)}, ${currentLocation.longitude.toFixed(5)}`
                    : 'No live GPS fix yet'}
                </Text>
                {gpsStatusMsg ? (
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.caption,
                      { color: colors.textSecondary, marginTop: 2 },
                    ]}
                  >
                    {gpsStatusMsg}
                  </Text>
                ) : null}
              </View>
              <TactileButton
                label={currentLocation ? 'Refresh' : 'Capture GPS'}
                variant="secondary"
                size="sm"
                pill
                loading={capturingGps}
                onPress={handleCaptureGps}
                accessibilityLabel="Capture current GPS coordinates"
              />
            </View>

            <View style={styles.sheetActions}>
              <TactileButton
                label="Cancel"
                variant="secondary"
                size="md"
                onPress={() => setShowAddForm(false)}
                style={{ flex: 1 }}
              />
              <TactileButton
                label="Save Offline"
                variant="primary"
                size="md"
                disabled={newName.trim().length === 0}
                onPress={handleSaveNewPlace}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : null}

        {/* Offline Search Status InsetGroupedSection */}
        <InsetGroupedSection
          title="Offline Search"
          footer={
            searchReadyRegions.length > 0
              ? `Searching ${searchReadyRegions.length} local region index${searchReadyRegions.length === 1 ? '' : 'es'} completely offline.`
              : 'Your saved places work 100% offline. Download a regional search index in Profile to search POIs without signal.'
          }
        >
          <InsetRow
            title="Local Search Index"
            subtitle={
              searchReadyRegions.length > 0
                ? `${searchReadyRegions.length} region${searchReadyRegions.length === 1 ? '' : 's'} verified`
                : 'Saved places only'
            }
            icon={
              searchReadyRegions.length > 0 ? (
                <CheckCircleIcon size={16} color="#FFFFFF" filled />
              ) : (
                <WifiOffIcon size={16} color="#FFFFFF" />
              )
            }
            iconBg={
              searchReadyRegions.length > 0
                ? KIP_ICON_BADGE_COLORS.ai
                : KIP_ICON_BADGE_COLORS.privacy
            }
            rightAccessory={
              <KipBadge
                label={
                  searchReadyRegions.length > 0
                    ? 'Indexed'
                    : isOffline
                      ? 'Saved Only'
                      : 'Not Downloaded'
                }
                tone={searchReadyRegions.length > 0 ? 'success' : 'accent'}
              />
            }
            showChevron
            onPress={() => router.push('/(tabs)/profile')}
            accessibilityLabel="Manage offline search indexes in Profile"
          />
        </InsetGroupedSection>

        {/* Saved Offline Places InsetGroupedSection */}
        <InsetGroupedSection
          title={`Saved Offline Places (${filteredSaved.length})`}
          actionLabel={showAddForm ? 'Done' : '+ Save Place'}
          onAction={handleOpenAddSheet}
        >
          {filteredSaved.length === 0 ? (
            <View style={styles.emptyState}>
              <View
                style={[
                  styles.emptyIconCircle,
                  { backgroundColor: colors.tintMuted },
                ]}
              >
                <PinIcon size={24} color={colors.tint} filled />
              </View>
              <Text
                style={[
                  KIP_TYPOGRAPHY.headline,
                  { color: colors.text, textAlign: 'center' },
                ]}
              >
                {query.trim().length > 0 || selectedCategory !== 'All'
                  ? 'No Matching Places'
                  : 'No Saved Places Yet'}
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  { color: colors.textSecondary, textAlign: 'center' },
                ]}
              >
                {query.trim().length > 0 || selectedCategory !== 'All'
                  ? 'Try clearing your search or choosing another category.'
                  : 'Pin trailheads, camps, or favorite stops locally so they stay reachable offline.'}
              </Text>
              {!showAddForm ? (
                <TactileButton
                  label="Save a Place Offline"
                  variant="primary"
                  size="md"
                  pill
                  icon={<PlusIcon size={17} color={colors.textInverse} />}
                  onPress={handleOpenAddSheet}
                  style={{ marginTop: KIP_SPACING.sm }}
                />
              ) : null}
            </View>
          ) : (
            filteredSaved.map((place) => (
              <InsetRow
                key={place.id}
                title={place.name}
                subtitle={`${place.latitude.toFixed(5)}, ${place.longitude.toFixed(5)} · ${place.label}`}
                icon={<PinIcon size={16} color="#FFFFFF" filled />}
                iconBg={getBadgeColorForPlace(place.label)}
                rightAccessory={<KipBadge label="Offline" tone="secondary" />}
                showChevron
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push('/(tabs)');
                }}
                accessibilityLabel={`${place.name}, ${place.label}, saved offline`}
              />
            ))
          )}
        </InsetGroupedSection>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingBottom: KIP_SPACING.xxl,
  },
  searchBar: {
    minHeight: KIP_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: KIP_RADII.pill,
    paddingLeft: KIP_SPACING.lg,
    paddingRight: KIP_SPACING.xs,
    marginBottom: KIP_SPACING.md,
  },
  searchInput: {
    flex: 1,
    minHeight: KIP_TOUCH_TARGET,
    paddingVertical: 8,
  },
  clearBtn: {
    width: KIP_TOUCH_TARGET,
    height: KIP_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryBar: {
    gap: KIP_SPACING.sm,
    paddingBottom: KIP_SPACING.xs,
  },
  categoryPill: {
    minHeight: KIP_TOUCH_TARGET,
    paddingHorizontal: 16,
    borderRadius: KIP_RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineSheet: {
    marginTop: KIP_SPACING.lg,
    borderRadius: KIP_RADII.xl,
    paddingHorizontal: KIP_SPACING.lg,
    paddingBottom: KIP_SPACING.lg,
  },
  inlineSheetGrabber: {
    paddingTop: 10,
    paddingBottom: 10,
  },
  sheetInput: {
    marginTop: KIP_SPACING.md,
    minHeight: 46,
    borderRadius: KIP_RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  labelPickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: KIP_SPACING.sm,
    marginTop: KIP_SPACING.md,
  },
  labelPill: {
    minHeight: KIP_TOUCH_TARGET,
    paddingHorizontal: 14,
    borderRadius: KIP_RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsCaptureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: KIP_SPACING.md,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 8,
    borderRadius: KIP_RADII.md,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: KIP_SPACING.md,
    marginTop: KIP_SPACING.lg,
  },
  emptyState: {
    alignItems: 'center',
    paddingHorizontal: KIP_SPACING.xl,
    paddingVertical: KIP_SPACING.xl,
    gap: KIP_SPACING.sm,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: KIP_SPACING.xs,
  },
});
