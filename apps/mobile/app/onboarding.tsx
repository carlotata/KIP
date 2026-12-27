import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Image,
  Keyboard,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Coordinates } from '@kip/shared-types';
import { haversineDistanceMeters } from '@kip/activity-core';
import {
  CheckCircleIcon,
  CloseIcon,
  DownloadIcon,
  FrameAreaIcon,
  GpsIcon,
  PinIcon,
} from '../src/components/KipIcons';
import { KipMapCanvas } from '../src/components/KipMapCanvas';
import { KipTopoBackdrop } from '../src/components/KipTopoBackdrop';
import { TactileButton, TactilePressable } from '../src/components/KipUI';
import {
  computeRadiusBoundingBox,
  estimateRadiusPackBytes,
  getPreviewZoomForRadius,
  hasAnyDownloadedOfflineMap,
  RADIUS_DEFAULT_KM,
  RADIUS_MAX_KM,
  RADIUS_MIN_KM,
} from '../src/features/offline-regions/localRadiusPack';
import { resolveAreaLabelForCoords } from '../src/features/offline-regions/mapPackDownloader';
import {
  searchPlacesOnline,
  type PlaceSearchResult,
} from '../src/features/offline-regions/placeSearch';
import { useDownloadJob } from '../src/features/offline-regions/downloadJob';
import { KipRadiusSlider } from '../src/components/KipRadiusSlider';
import { DownloadProgressTile } from '../src/components/DownloadProgressTile';
import { useKipTheme } from '../src/theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TOUCH_TARGET,
  KIP_TYPOGRAPHY,
} from '../src/theme/tokens';
import { useKipStore } from '../src/store/useKipStore';
import { ensureForegroundLocationPermission } from '../src/features/tracking/locationPermissions';

const KIP_FAVICON = require('../assets/kip/favicon.png');
const FALLBACK_WORLD_CENTER: Coordinates = {
  latitude: 37.7749,
  longitude: -122.4194,
};

export default function OnboardingScreen() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const currentLocation = useKipStore((s) => s.currentLocation);
  const setCurrentLocation = useKipStore((s) => s.setCurrentLocation);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const completeOnboarding = useKipStore((s) => s.completeOnboarding);
  const legalAccepted = useKipStore((s) => s.legalAccepted);
  const acceptLegalTerms = useKipStore((s) => s.acceptLegalTerms);

  const [targetCenter, setTargetCenter] = useState<Coordinates>(
    currentLocation ?? FALLBACK_WORLD_CENTER,
  );
  const [radiusKm, setRadiusKm] = useState<number>(RADIUS_DEFAULT_KM);
  const [areaName, setAreaName] = useState<string>('Locating your area...');
  const [countryCode, setCountryCode] = useState<string>('LOCAL');
  const [locating, setLocating] = useState(false);
  const [gpsLocked, setGpsLocked] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [fitRadiusNonce, setFitRadiusNonce] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PlaceSearchResult[]>([]);
  // The download starts only after the user accepts the terms.
  const [consent, setConsent] = useState(legalAccepted);

  // The job lives outside the screen, so a download keeps running in the
  // background and finishes even if this screen unmounts.
  const jobStatus = useDownloadJob((s) => s.status);
  const downloadPct = useDownloadJob((s) => s.progressPct);
  const jobLabel = useDownloadJob((s) => s.areaLabel);
  const jobError = useDownloadJob((s) => s.error);
  const startDownload = useDownloadJob((s) => s.startDownload);
  const cancelDownload = useDownloadJob((s) => s.cancelDownload);
  const resetDownloadJob = useDownloadJob((s) => s.resetDownloadJob);
  const cancelling = useDownloadJob((s) => s.cancelling);
  const notice = useDownloadJob((s) => s.notice);

  const downloading = jobStatus === 'downloading';
  const displayStatus = jobError ?? statusMsg;

  // The screen can unmount when the user continues in the background.
  const mountedRef = useRef(true);
  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  const hasMapReady = hasAnyDownloadedOfflineMap(offlineRegions);

  // Block hardware back only during first-run onboarding when no map is installed yet
  useEffect(() => {
    if (hasMapReady) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [hasMapReady]);

  const refreshLabel = useCallback(async (coords: Coordinates) => {
    const resolved = await resolveAreaLabelForCoords(coords);
    setAreaName(resolved.areaName);
    setCountryCode(resolved.countryCode);
  }, []);

  const locateCurrentArea = useCallback(async () => {
    setLocating(true);
    setStatusMsg(null);
    try {
      const granted = await ensureForegroundLocationPermission();
      if (!granted) {
        setPermissionDenied(true);
        setAreaName('Drag map to your local area');
        setStatusMsg('Location is off. Drag the map to frame your area, or open Settings to allow it.');
        return;
      }
      setPermissionDenied(false);
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const coords: Coordinates = {
        latitude: Number(pos.coords.latitude.toFixed(5)),
        longitude: Number(pos.coords.longitude.toFixed(5)),
      };
      setCurrentLocation(coords, pos.coords.accuracy ?? 15);
      setTargetCenter(coords);
      setGpsLocked(true);
      setRecenterNonce((n) => n + 1);
      await refreshLabel(coords);
    } catch {
      setAreaName('Drag map to your local area');
    } finally {
      setLocating(false);
    }
  }, [refreshLabel, setCurrentLocation]);

  useEffect(() => {
    void locateCurrentArea();
  }, [locateCurrentArea]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void searchPlacesOnline({
        query: q,
        biasCenter: targetCenter,
        limit: 5,
        signal: controller.signal,
      }).then((hits) => {
        if (!controller.signal.aborted) setSearchResults(hits);
      });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, targetCenter]);

  const previewBbox = useMemo(
    () => computeRadiusBoundingBox(targetCenter, radiusKm),
    [targetCenter, radiusKm],
  );

  const sizeEstimate = useMemo(
    () => estimateRadiusPackBytes(radiusKm),
    [radiusKm],
  );


  const handleMapDragged = useCallback(
    (nextCenter: Coordinates) => {
      // Pinch-zooming out/in nudges the viewport center slightly. When GPS is
      // locked, ignore tiny shifts (< 250m) so zooming out keeps the GPS lock.
      if (
        gpsLocked &&
        currentLocation &&
        haversineDistanceMeters(currentLocation, nextCenter) < 250
      ) {
        return;
      }
      setGpsLocked(false);
      setTargetCenter(nextCenter);
      void refreshLabel(nextCenter);
    },
    [currentLocation, gpsLocked, refreshLabel],
  );

  const handleDownloadAndStart = async () => {
    if (downloading || !consent) return;
    setStatusMsg(null);
    resetDownloadJob();
    acceptLegalTerms();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    // Do not save a placeholder as the area name.
    const usableAreaName =
      areaName === 'Locating your area...' || areaName.startsWith('Drag map')
        ? undefined
        : areaName;

    const region = await startDownload({
      center: targetCenter,
      radiusKm,
      areaName: usableAreaName,
      countryCode,
      label: `${usableAreaName ?? 'Local area'} · ${radiusKm} km`,
    });

    if (!region) {
      if (mountedRef.current) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
      return;
    }

    // The download job already saved the region and its places. When the user
    // continued in the background, the job already marked onboarding done and
    // the app is on the map, so do not navigate again.
    if (!mountedRef.current) return;

    completeOnboarding();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.replace('/(tabs)');
  };

  const handleEnterIfAlreadyDownloaded = () => {
    completeOnboarding();
    router.replace('/(tabs)');
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <KipTopoBackdrop />

      {/* Top Cartridge Header matching Landing Page Handheld Lens */}
      <View
        style={[
          styles.headerWrap,
          { paddingTop: Math.max(insets.top + 10, 18) },
        ]}
      >
        <View
          style={[
            styles.headerBar,
            {
              backgroundColor: colors.shell,
              borderColor: colors.border,
              borderBottomColor: colors.shellShadow,
            },
          ]}
        >
          <View style={styles.brandLockup}>
            <Image source={KIP_FAVICON} style={styles.brandFavicon} />
            <Text style={[styles.brandWord, { color: colors.primary }]}>KIP</Text>
          </View>
          <View style={styles.headerTextCol}>
            <Text style={[KIP_TYPOGRAPHY.headline, { color: colors.text }]}>
              Download Your Local Map
            </Text>
            <Text
              style={[KIP_TYPOGRAPHY.footnote, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              Drag to frame your area &amp; pick a radius before going offline.
            </Text>
          </View>
          {hasMapReady ? (
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Close add map area"
              style={[styles.closeHeaderBtn, { borderColor: colors.border }]}
            >
              <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.text, fontWeight: '800' }]}>
                Close
              </Text>
            </Pressable>
          ) : null}
        </View>

        <View
          style={[
            styles.searchBarRow,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <PinIcon size={15} color={colors.primary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search city or place to jump..."
            placeholderTextColor={colors.textTertiary}
            returnKeyType="search"
            accessibilityLabel="Search city or place to frame map"
            style={[KIP_TYPOGRAPHY.body, styles.searchInput, { color: colors.text }]}
          />
          {searchQuery.length > 0 ? (
            <Pressable
              onPress={() => {
                setSearchQuery('');
                setSearchResults([]);
              }}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              style={styles.clearSearchBtn}
            >
              <CloseIcon size={15} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        {searchResults.length > 0 ? (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={[
              styles.searchDropdown,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            {searchResults.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => {
                  setGpsLocked(false);
                  setTargetCenter(item.coords);
                  setAreaName(item.name);
                  setRecenterNonce((n) => n + 1);
                  setSearchQuery(item.name);
                  setSearchResults([]);
                  Keyboard.dismiss();
                  void Haptics.selectionAsync();
                }}
                style={({ pressed }) => [
                  styles.searchResultRow,
                  {
                    backgroundColor: pressed ? colors.surfacePressed : colors.surface,
                    borderBottomColor: colors.border,
                  },
                ]}
              >
                <PinIcon size={14} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[KIP_TYPOGRAPHY.subhead, { color: colors.text, fontWeight: '700' }]}
                    numberOfLines={1}
                  >
                    {item.name}
                  </Text>
                  <Text
                    style={[KIP_TYPOGRAPHY.caption, { color: colors.textSecondary }]}
                    numberOfLines={1}
                  >
                    {item.subtitle}
                  </Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </View>

      {/* Draggable Handheld Lens Map Stage */}
      <View style={styles.lensStage}>
        <View
          style={[
            styles.lensBezel,
            { backgroundColor: colors.bezel },
          ]}
        >
          <View style={styles.lensTopMeta}>
            <Text style={styles.lensMonoText} numberOfLines={1}>
              {locating ? 'LOCATING GPS...' : areaName.toUpperCase()}
            </Text>
            <Text style={[styles.lensMonoText, { color: '#7EE2BA' }]}>
              {radiusKm} KM · {sizeEstimate.labelMb}
            </Text>
          </View>

          <View style={styles.mapFrame}>
            <KipMapCanvas
              currentLocation={currentLocation}
              cameraCenter={targetCenter}
              previewBbox={previewBbox}
              fitBboxKey={`${radiusKm}:${fitRadiusNonce}`}
              recenterNonce={recenterNonce}
              onCenterChange={handleMapDragged}
            />

            {/* Center Crosshair Reticle (pointer-events none so dragging stays smooth) */}
            <View pointerEvents="none" style={styles.reticleOverlay}>
              <FrameAreaIcon size={28} color={colors.primary} strokeWidth={2.2} />
            </View>

            {/* Re-center on My GPS button */}
            {downloading ? (
              <DownloadProgressTile
                progressPct={downloadPct}
                label={jobLabel ?? `${areaName} · ${radiusKm} km`}
                note={
                  notice ??
                  'You can switch apps. The download keeps running in the background.'
                }
                cancelling={cancelling}
                onCancel={() => void cancelDownload()}
              />
            ) : null}

            {!downloading ? (
            <View style={styles.locateBtnAnchor}>
              <TactilePressable
                onPress={() => void locateCurrentArea()}
                haptic="light"
                accessibilityLabel="Center map on my current GPS location"
                contentStyle={[
                  styles.locateBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderBottomColor: colors.shellShadow,
                  },
                ]}
              >
                <GpsIcon size={18} color={colors.primary} />
                <Text
                  style={[
                    KIP_TYPOGRAPHY.footnote,
                    { color: colors.text, fontWeight: '700' },
                  ]}
                >
                  My GPS
                </Text>
              </TactilePressable>
            </View>
            ) : null}
          </View>
        </View>
      </View>

      {/* Bottom Radius Selector & Download Cartridge Dock */}
      <View
        style={[
          styles.bottomDock,
          {
            backgroundColor: colors.shell,
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}
      >
        <View style={styles.radiusHeaderRow}>
          <Text style={[KIP_TYPOGRAPHY.subhead, { color: colors.text, fontWeight: '700' }]}>
            Download Radius
          </Text>
          <View style={styles.radiusHeaderRight}>
            <Text
              style={[
                KIP_TYPOGRAPHY.footnote,
                KIP_TABULAR_NUMS,
                { color: colors.primary, fontWeight: '800' },
              ]}
            >
              {radiusKm} km · {sizeEstimate.labelMb}
            </Text>
            <Pressable
              onPress={() => setFitRadiusNonce((n) => n + 1)}
              accessibilityRole="button"
              accessibilityLabel="Zoom out to show the whole radius"
              style={[styles.fitRadiusBtn, { borderColor: colors.border }]}
            >
              <FrameAreaIcon size={13} color={colors.primary} />
              <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.text }]}>FIT</Text>
            </Pressable>
          </View>
        </View>

        <KipRadiusSlider
          value={radiusKm}
          min={RADIUS_MIN_KM}
          max={RADIUS_MAX_KM}
          disabled={downloading}
          onChange={setRadiusKm}
        />

        {displayStatus ? (
          <View style={styles.statusRow}>
            <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.accent, flex: 1 }]}>
              {displayStatus}
            </Text>
            {permissionDenied ? (
              <Pressable
                onPress={() => void Linking.openSettings()}
                accessibilityRole="button"
                accessibilityLabel="Open device settings to enable location"
                style={[styles.settingsLinkBtn, { borderColor: colors.border }]}
              >
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.primary, fontWeight: '800' }]}>
                  Settings
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <TactilePressable
          onPress={() => setConsent((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ checked: consent }}
          contentStyle={styles.consentRow}
        >
          <View
            style={[
              styles.consentBox,
              {
                backgroundColor: consent ? colors.primary : 'transparent',
                borderColor: consent ? colors.primary : colors.border,
              },
            ]}
          >
            {consent ? (
              <Text style={[styles.consentMark, { color: colors.onPrimary }]}>✓</Text>
            ) : null}
          </View>
          <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textSecondary, flex: 1 }]}>
            I agree to the Terms of Service, Privacy Policy and Safety Disclaimer.
            KIP is not for emergency use and its maps and routes can be wrong.
          </Text>
        </TactilePressable>

        <TactileButton
          label={
            downloading
              ? 'Continue in Background'
              : consent
                ? `Download ${radiusKm} km Map & Start`
                : 'Accept the terms to download'
          }
          variant="primary"
          size="lg"
          fullWidth
          disabled={!downloading && !consent}
          icon={
            downloading ? (
              <CheckCircleIcon size={18} color={colors.onPrimary} />
            ) : (
              <DownloadIcon size={18} color={colors.onPrimary} />
            )
          }
          onPress={() => {
            if (downloading) {
              // The map download is already running in the background. Let the
              // user enter now; the map screen tracks progress until saved.
              completeOnboarding();
              router.replace('/(tabs)');
              return;
            }
            void handleDownloadAndStart();
          }}
        />

        {hasMapReady && !downloading ? (
          <TactileButton
            label="Continue with Installed Map"
            variant="secondary"
            size="md"
            fullWidth
            icon={<CheckCircleIcon size={16} color={colors.primary} />}
            onPress={handleEnterIfAlreadyDownloaded}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerWrap: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingBottom: KIP_SPACING.sm,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: KIP_RADII.lg,
    borderWidth: 1,
  },
  brandLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandFavicon: {
    width: 34,
    height: 34,
    borderRadius: 9,
  },
  brandWord: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  closeHeaderBtn: {
    minHeight: KIP_TOUCH_TARGET,
    paddingHorizontal: 12,
    borderRadius: KIP_RADII.sm,
    borderWidth: KIP_BORDER_WIDTH,
    justifyContent: 'center',
  },
  lensStage: {
    flex: 1,
    paddingHorizontal: KIP_SPACING.lg,
    paddingVertical: KIP_SPACING.xs,
  },
  lensBezel: {
    flex: 1,
    borderRadius: 20,
    padding: 12,
  },
  lensTopMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  lensMonoText: {
    color: 'rgba(235, 243, 239, 0.85)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    flexShrink: 1,
  },
  mapFrame: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  reticleOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locateBtnAnchor: {
    position: 'absolute',
    right: 10,
    bottom: 10,
  },
  locateBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: KIP_RADII.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bottomDock: {
    borderTopWidth: 1.5,
    paddingHorizontal: KIP_SPACING.lg,
    paddingTop: 14,
    gap: 10,
  },
  radiusHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  radiusHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fitRadiusBtn: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: KIP_BORDER_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settingsLinkBtn: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: KIP_BORDER_WIDTH,
    justifyContent: 'center',
  },
  consentRow: {
    minHeight: KIP_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  consentBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  consentMark: {
    fontSize: 14,
    fontWeight: '900',
    lineHeight: 16,
  },
  searchBarRow: {
    marginTop: 8,
    minHeight: KIP_TOUCH_TARGET,
    borderRadius: KIP_RADII.md,
    borderWidth: KIP_BORDER_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 8,
  },
  clearSearchBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchDropdown: {
    marginTop: 6,
    maxHeight: 160,
    borderRadius: KIP_RADII.md,
    borderWidth: KIP_BORDER_WIDTH,
  },
  searchResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
});
