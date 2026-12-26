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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import type { SavedPlace } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_ICON_BADGE_COLORS,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TOUCH_TARGET,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
import { KipTopoBackdrop } from '../../src/components/KipTopoBackdrop';
import { useKipStore } from '../../src/store/useKipStore';
import {
  CheckCircleIcon,
  CheckIcon,
  CloseIcon,
  GpsIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
  WifiOffIcon,
} from '../../src/components/KipIcons';
import {
  KipBadge,
  SheetGrabber,
  TactileButton,
  TactilePressable,
} from '../../src/components/KipUI';
import {
  KipLensHeader,
  PanelBlock,
  SetupPanel,
  SetupRow,
} from '../../src/components/KipPanels';

const CATEGORIES = ['All', 'Favorite', 'Trailhead', 'Home', 'Work'] as const;
const SAVE_LABELS: Array<{ label: string; value: SavedPlace['label'] }> = [
  { label: 'Favorite', value: 'favorite' },
  { label: 'Trailhead', value: 'trailhead' },
  { label: 'Home', value: 'home' },
  { label: 'Work', value: 'work' },
];

export default function ExploreScreen() {
  const { colors } = useKipTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingPlaceId, setEditingPlaceId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newLabel, setNewLabel] = useState<SavedPlace['label']>('favorite');
  const [capturingGps, setCapturingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);

  const isOffline = useKipStore((s) => s.isOffline);
  const currentLocation = useKipStore((s) => s.currentLocation);
  const setCurrentLocation = useKipStore((s) => s.setCurrentLocation);
  const savedPlaces = useKipStore((s) => s.savedPlaces);
  const addSavedPlace = useKipStore((s) => s.addSavedPlace);
  const updateSavedPlace = useKipStore((s) => s.updateSavedPlace);
  const removeSavedPlace = useKipStore((s) => s.removeSavedPlace);
  const setFocusedPlaceId = useKipStore((s) => s.setFocusedPlaceId);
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
    setEditingPlaceId(null);
    setNewName('');
    if (selectedCategory !== 'All') {
      const normalized = selectedCategory.toLowerCase() as SavedPlace['label'];
      setNewLabel(normalized);
    }
    setShowAddForm((prev) => !prev);
  };

  const handleStartEditPlace = (place: SavedPlace) => {
    setGpsStatusMsg(null);
    setEditingPlaceId(place.id);
    setNewName(place.name);
    setNewLabel(place.label);
    setShowAddForm(true);
    void Haptics.selectionAsync();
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
    if (editingPlaceId) {
      updateSavedPlace(editingPlaceId, { name: trimmed, label: newLabel });
      setEditingPlaceId(null);
      setNewName('');
      setShowAddForm(false);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return;
    }
    if (!currentLocation) {
      setGpsStatusMsg('Waiting for GPS lock. Tap "Use Current GPS" first.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    const now = Date.now();
    const lat = currentLocation.latitude;
    const lng = currentLocation.longitude;
    addSavedPlace({
      id: `place_${now}`,
      userId,
      name: trimmed,
      label: newLabel,
      latitude: lat,
      longitude: lng,
      address: `Captured at ${lat.toFixed(5)}, ${lng.toFixed(5)}`,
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
    if (label === 'work') return KIP_ICON_BADGE_COLORS.preferences;
    return KIP_ICON_BADGE_COLORS.explore;
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <KipTopoBackdrop />
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <KipLensHeader
          includeTopInset
          topInset={insets.top}
          statusLabel={isOffline ? 'GPS LOCK · OFFLINE' : 'GPS LOCK'}
          title="Places"
          subtitle={`${savedPlaces.length} pinned place${savedPlaces.length === 1 ? '' : 's'} saved on this phone`}
          mascot={<PinIcon size={30} color={colors.primary} filled />}
          chips={[{ label: 'SAVED OFFLINE', live: true }, { label: 'NO CLOUD' }]}
          rightAccessory={
            <TactilePressable
              onPress={handleOpenAddSheet}
              haptic="light"
              accessibilityLabel={
                showAddForm ? 'Close save place form' : 'Save a new offline place'
              }
              contentStyle={[
                styles.headerActionBtn,
                {
                  backgroundColor: colors.primary,
                  borderColor: colors.primaryShadow,
                },
              ]}
            >
              {showAddForm ? (
                <CloseIcon size={16} color={colors.onPrimary} />
              ) : (
                <PlusIcon size={18} color={colors.onPrimary} />
              )}
            </TactilePressable>
          }
        />

        {/* Material 3 Expressive 56dp Search Bar */}
        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: KIP_BORDER_WIDTH,
              borderBottomWidth: 3,
              borderBottomColor: colors.shellShadow,
            },
          ]}
        >
          <SearchIcon size={20} color={colors.textSecondary} />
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

        {/* Material 3 Filter Chips */}
        <ScrollView
          nestedScrollEnabled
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
                scaleTo={0.95}
                accessibilityRole="tab"
                accessibilityLabel={`Filter by ${cat}`}
                accessibilityState={{ selected: active }}
                contentStyle={[
                  styles.categoryPill,
                  {
                    backgroundColor: active
                      ? colors.secondaryContainer
                      : colors.surfaceContainerLow,
                  },
                ]}
              >
                {active ? (
                  <CheckIcon size={14} color={colors.onSecondaryContainer} />
                ) : null}
                <Text
                  style={[
                    KIP_TYPOGRAPHY.subhead,
                    {
                      color: active
                        ? colors.onSecondaryContainer
                        : colors.textSecondary,
                      fontWeight: active ? '700' : '600',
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

        {/* Expressive Inline Save Place Card */}
        {showAddForm ? (
          <View
            style={[
              styles.inlineSheet,
              {
                backgroundColor: colors.surfaceContainerLow,
              },
            ]}
          >
            <SheetGrabber style={styles.inlineSheetGrabber} />
            <Text
              accessibilityRole="header"
              style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}
            >
              {editingPlaceId ? 'Edit Saved Place' : 'Save Offline Place'}
            </Text>
            <Text
              style={[
                KIP_TYPOGRAPHY.subhead,
                { color: colors.textSecondary, marginTop: 4 },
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
                  backgroundColor: colors.surfaceContainerHigh,
                },
              ]}
            />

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
                          ? colors.primaryContainer
                          : colors.surfaceContainerHigh,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        KIP_TYPOGRAPHY.footnote,
                        {
                          color: selected
                            ? colors.onPrimaryContainer
                            : colors.textSecondary,
                          fontWeight: '700',
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </TactilePressable>
                );
              })}
            </View>

            <View
              style={[
                styles.gpsCaptureRow,
                { backgroundColor: colors.surfaceContainerHigh },
              ]}
            >
              <GpsIcon size={18} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    KIP_TYPOGRAPHY.footnote,
                    KIP_TABULAR_NUMS,
                    { color: colors.text, fontWeight: '600' },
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
                label={editingPlaceId ? 'Update Place' : 'Save Offline'}
                variant="primary"
                size="md"
                disabled={newName.trim().length === 0}
                onPress={handleSaveNewPlace}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : null}

        {/* Offline Search Status */}
        <SetupPanel
          kicker="01 / SEARCH"
          title="Offline search index"
          caption="Names and pins work with zero signal."
          footer={
            searchReadyRegions.length > 0
              ? `Searching ${searchReadyRegions.length} local region index${searchReadyRegions.length === 1 ? '' : 'es'} completely offline.`
              : 'Your saved places work 100% offline. Download a map area to add local place search.'
          }
        >
          <SetupRow
            title="Local search index"
            subtitle={
              searchReadyRegions.length > 0
                ? `${searchReadyRegions.length} region${searchReadyRegions.length === 1 ? '' : 's'} verified`
                : 'Saved places only'
            }
            icon={
              searchReadyRegions.length > 0 ? (
                <CheckCircleIcon size={16} color={colors.primary} filled />
              ) : (
                <WifiOffIcon size={16} color={colors.primary} />
              )
            }
            onPress={() => router.push('/(tabs)/profile')}
            last
            accessory={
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
          />
        </SetupPanel>

        {/* Saved Offline Places */}
        <SetupPanel
          kicker="02 / PINNED PLACES"
          title={`Saved places (${filteredSaved.length})`}
          caption="Tap a pin to show it on the map. Everything is stored locally."
          actionLabel={showAddForm ? 'DONE' : '+ SAVE PLACE'}
          onAction={handleOpenAddSheet}
        >
          {filteredSaved.length === 0 ? (
            <PanelBlock last>
            <View style={styles.emptyState}>
              <View
                style={[
                  styles.emptyIconCircle,
                  { backgroundColor: colors.primaryContainer },
                ]}
              >
                <PinIcon size={26} color={colors.onPrimaryContainer} filled />
              </View>
              <Text
                style={[
                  KIP_TYPOGRAPHY.title2,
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
                  icon={<PlusIcon size={17} color={colors.onPrimary} />}
                  onPress={handleOpenAddSheet}
                  style={{ marginTop: KIP_SPACING.sm }}
                />
              ) : null}
            </View>
            </PanelBlock>
          ) : (
            filteredSaved.map((place, index) => (
              <SetupRow
                key={place.id}
                title={place.name}
                subtitle={`${place.latitude.toFixed(5)}, ${place.longitude.toFixed(5)} · ${place.label}`}
                icon={<PinIcon size={16} color={getBadgeColorForPlace(place.label)} filled />}
                last={index === filteredSaved.length - 1}
                onPress={() => {
                  setFocusedPlaceId(place.id);
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push('/(tabs)');
                }}
                accessory={
                  <View style={styles.rowActions}>
                    <TactilePressable
                      onPress={() => handleStartEditPlace(place)}
                      accessibilityLabel={`Edit ${place.name}`}
                      contentStyle={[
                        styles.editPill,
                        { backgroundColor: colors.secondaryContainer },
                      ]}
                    >
                      <Text
                        style={[
                          KIP_TYPOGRAPHY.caption,
                          { color: colors.onSecondaryContainer },
                        ]}
                      >
                        EDIT
                      </Text>
                    </TactilePressable>
                    <TactilePressable
                      onPress={() => {
                        removeSavedPlace(place.id);
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }}
                      accessibilityLabel={`Delete ${place.name}`}
                      contentStyle={styles.rowDeleteBtn}
                    >
                      <TrashIcon size={15} color={colors.danger} />
                    </TactilePressable>
                  </View>
                }
              />
            ))
          )}
        </SetupPanel>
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
    paddingBottom: KIP_SPACING.xl,
  },
  searchBar: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: KIP_RADII.pill,
    paddingLeft: 18,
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
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryBar: {
    gap: KIP_SPACING.sm,
    paddingBottom: KIP_SPACING.xs,
  },
  categoryPill: {
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: KIP_RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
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
    minHeight: 52,
    borderRadius: KIP_RADII.md,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  labelPickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: KIP_SPACING.sm,
    marginTop: KIP_SPACING.md,
  },
  labelPill: {
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: KIP_RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsCaptureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: KIP_SPACING.md,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 8,
    borderRadius: KIP_RADII.md,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: KIP_SPACING.md,
    marginTop: KIP_SPACING.lg,
  },
  headerActionBtn: {
    width: 36,
    height: 36,
    borderRadius: KIP_RADII.sm,
    borderWidth: KIP_BORDER_WIDTH,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editPill: {
    paddingHorizontal: 9,
    height: 28,
    borderRadius: KIP_RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowDeleteBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    alignItems: 'center',
    paddingHorizontal: KIP_SPACING.xl,
    paddingVertical: KIP_SPACING.xl,
    gap: KIP_SPACING.sm,
  },
  emptyIconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: KIP_SPACING.xs,
  },
});
