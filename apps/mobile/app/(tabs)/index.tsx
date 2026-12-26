import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import type { ActivityRecord, Coordinates } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TOUCH_TARGET,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
import {
  formatDistance,
  formatDuration,
  useKipStore,
} from '../../src/store/useKipStore';
import {
  ArrowRightIcon,
  CloseIcon,
  DownloadIcon,
  FrameAreaIcon,
  GpsIcon,
  PinIcon,
  PlayIcon,
  StopIcon,
} from '../../src/components/KipIcons';
import { TactileButton, TactilePressable } from '../../src/components/KipUI';
import { KipMapCanvas } from '../../src/components/KipMapCanvas';
import { OfflineNavigationService } from '../../src/features/navigation/navigationService';
import { fetchRoadRoute } from '../../src/features/navigation/roadRouter';
import {
  searchPlacesOnline,
  type PlaceSearchResult,
} from '../../src/features/offline-regions/placeSearch';
import {
  computeRadiusBoundingBox,
  estimateRadiusPackBytes,
  findCoveringDownloadedRegion,
  hasAnyDownloadedOfflineMap,
  isPointInsideBbox,
  RADIUS_DEFAULT_KM,
  RADIUS_MAX_KM,
  RADIUS_MIN_KM,
} from '../../src/features/offline-regions/localRadiusPack';
import { loadLocalRoutingGraphForRegion } from '../../src/features/offline-regions/mapPackDownloader';
import { useDownloadJob } from '../../src/features/offline-regions/downloadJob';
import { KipRadiusSlider } from '../../src/components/KipRadiusSlider';
import { DownloadProgressTile } from '../../src/components/DownloadProgressTile';
import { ensureCachedMapStyle } from '../../src/features/offline-regions/styleCache';
import {
  getActiveTrackProcessor,
  startBackgroundTrackingSession,
  stopBackgroundTrackingSession,
} from '../../src/features/tracking/backgroundTracker';
import {
  notifyArrivalConfirmed,
  notifyOffRoute,
} from '../../src/services/notifications';
import { persistActivityPoint } from '../../src/database/repository';

const KIP_FAVICON = require('../../assets/kip/favicon.png');

interface CandidateDestination {
  id: string;
  name: string;
  subtitle: string;
  coords: Coordinates;
}

function parseCoordinateQuery(raw: string): Coordinates | null {
  const match = raw
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { latitude: lat, longitude: lng };
}

export default function MapScreen() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const navServiceRef = useRef(new OfflineNavigationService());

  const currentLocation = useKipStore((s) => s.currentLocation);
  const setCurrentLocation = useKipStore((s) => s.setCurrentLocation);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const upsertOfflineRegion = useKipStore((s) => s.upsertOfflineRegion);
  const offlineDestinations = useKipStore((s) => s.offlineDestinations);
  const savedPlaces = useKipStore((s) => s.savedPlaces);
  const focusedPlaceId = useKipStore((s) => s.focusedPlaceId);
  const setFocusedPlaceId = useKipStore((s) => s.setFocusedPlaceId);
  const activeRoute = useKipStore((s) => s.activeRoute);
  const activeDestinationName = useKipStore((s) => s.activeDestinationName);
  const activeDestinationCoords = useKipStore((s) => s.activeDestinationCoords);
  const isNavigating = useKipStore((s) => s.isNavigating);
  const setActiveRoute = useKipStore((s) => s.setActiveRoute);
  const setIsNavigating = useKipStore((s) => s.setIsNavigating);
  const activeActivity = useKipStore((s) => s.activeActivity);
  const setActiveActivity = useKipStore((s) => s.setActiveActivity);
  const saveCompletedActivity = useKipStore((s) => s.saveCompletedActivity);
  const units = useKipStore((s) => s.settings.units);
  const routingProfile = useKipStore((s) => s.settings.defaultRoutingProfile);
  const defaultVisibility = useKipStore((s) => s.settings.defaultActivityVisibility);
  const userId = useKipStore((s) => (s.user.isGuest ? null : s.user.id));

  const [destinationQuery, setDestinationQuery] = useState(
    activeDestinationName ?? '',
  );
  const [inputFocused, setInputFocused] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [liveTimerMs, setLiveTimerMs] = useState(0);
  const lastOffRouteAlertAtRef = useRef(0);

  // Inline draggable radius download mode (for adding a new local area anytime)
  const [downloadMode, setDownloadMode] = useState(false);
  const [dragCenter, setDragCenter] = useState<Coordinates | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(RADIUS_DEFAULT_KM);
  const [areaSearchQuery, setAreaSearchQuery] = useState('');
  const [areaSearchResults, setAreaSearchResults] = useState<PlaceSearchResult[]>([]);
  const [onlineCandidates, setOnlineCandidates] = useState<CandidateDestination[]>([]);
  const [routingBusy, setRoutingBusy] = useState(false);

  // The download job lives outside the screen, so it continues in the background.
  const jobStatus = useDownloadJob((s) => s.status);
  const downloadPct = useDownloadJob((s) => s.progressPct);
  const jobLabel = useDownloadJob((s) => s.areaLabel);
  const jobError = useDownloadJob((s) => s.error);
  const startDownload = useDownloadJob((s) => s.startDownload);
  const cancelDownload = useDownloadJob((s) => s.cancelDownload);
  const resetDownloadJob = useDownloadJob((s) => s.resetDownloadJob);
  const cancelling = useDownloadJob((s) => s.cancelling);
  const jobNotice = useDownloadJob((s) => s.notice);
  const downloading = jobStatus === 'downloading';

  const hasDownloadedMap = useMemo(
    () => hasAnyDownloadedOfflineMap(offlineRegions),
    [offlineRegions],
  );

  // Style JSON saved with the pack, so a downloaded region opens with no network.
  const [offlineStyle, setOfflineStyle] = useState<Record<string, unknown> | null>(null);
  // Reload on every region change: a second download in this session must pick
  // up the new style, and an older ready region gets a style saved now.
  useEffect(() => {
    let cancelled = false;
    void ensureCachedMapStyle(offlineRegions).then((style) => {
      if (!cancelled) setOfflineStyle(style);
    });
    return () => {
      cancelled = true;
    };
  }, [offlineRegions]);

  const defaultRegionCenter = useMemo<Coordinates | null>(() => {
    const first = offlineRegions.find((r) => r.navigationReady);
    if (!first) return null;
    return {
      latitude: Number(((first.bbox.minLat + first.bbox.maxLat) / 2).toFixed(5)),
      longitude: Number(((first.bbox.minLng + first.bbox.maxLng) / 2).toFixed(5)),
    };
  }, [offlineRegions]);

  const effectiveOrigin = currentLocation ?? defaultRegionCenter;

  // Automatically acquire Current Location on mount
  const acquireCurrentLocation = useCallback(async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const coords: Coordinates = {
        latitude: Number(pos.coords.latitude.toFixed(5)),
        longitude: Number(pos.coords.longitude.toFixed(5)),
      };
      setCurrentLocation(coords, pos.coords.accuracy ?? 15);
      setRecenterNonce((n) => n + 1);
    } catch {
      // Uses downloaded region center if indoor/simulator GPS fix fails
    } finally {
      setLocating(false);
    }
  }, [setCurrentLocation]);

  useEffect(() => {
    void acquireCurrentLocation();
  }, [acquireCurrentLocation]);

  // Intercept Android hardware back to dismiss inline overlays before exiting
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (downloadMode) {
        setDownloadMode(false);
        return true;
      }
      if (inputFocused) {
        setInputFocused(false);
        Keyboard.dismiss();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [downloadMode, inputFocused]);

  // Live auto-running trip timer badge while navigating/recording
  useEffect(() => {
    if (!activeActivity || activeActivity.status !== 'recording') {
      if (activeActivity) {
        setLiveTimerMs(activeActivity.elapsedDurationMs);
      } else {
        setLiveTimerMs(0);
      }
      return;
    }
    const tick = () => {
      const proc = getActiveTrackProcessor();
      if (proc) {
        setLiveTimerMs(proc.getMetrics(Date.now()).elapsedDurationMs);
      } else {
        setLiveTimerMs(Date.now() - activeActivity.startedAt);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeActivity]);

  const ensureAutoTimerRunning = useCallback(
    async (destLabel: string) => {
      if (activeActivity && activeActivity.status === 'recording') return;
      const now = Date.now();
      const actId = `act_${now}`;
      const record: ActivityRecord = {
        id: actId,
        userId,
        title: `To ${destLabel}`,
        type: 'walking',
        status: 'recording',
        visibility: defaultVisibility,
        startedAt: now,
        endedAt: null,
        distanceMeters: 0,
        elapsedDurationMs: 0,
        movingDurationMs: 0,
        averageSpeedMps: 0,
        maxSpeedMps: 0,
        elevationGainMeters: null,
        elevationLossMeters: null,
        startLat: effectiveOrigin?.latitude ?? null,
        startLng: effectiveOrigin?.longitude ?? null,
        endLat: null,
        endLng: null,
        destinationId: null,
        arrivedAtDestination: false,
        routePolyline: null,
        notes: null,
        updatedAt: now,
        deletedAt: null,
        syncVersion: 1,
      };
      setActiveActivity(record);
      try {
        await startBackgroundTrackingSession({
          activityId: actId,
          activityType: 'walking',
          startedAt: now,
          sink: {
            onAcceptedSample: async (activityId, sample, snapshot) => {
              await persistActivityPoint(
                activityId,
                snapshot.acceptedPointsCount,
                sample,
                JSON.stringify(snapshot),
              );
            },
          },
        });
      } catch {
        // Timer still runs cleanly via timestamp delta even if background GPS permission is restricted
      }
    },
    [activeActivity, defaultVisibility, effectiveOrigin, setActiveActivity, userId],
  );

  const routeToDestination = useCallback(
    async (destCoords: Coordinates, destName: string) => {
      setNotice(null);

      // Strict Gate: Never route unless user downloaded a local offline map first
      if (!hasDownloadedMap) {
        setNotice('Download your local map area first before routing.');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        return;
      }

      if (!effectiveOrigin) {
        setNotice('Acquiring current location...');
        await acquireCurrentLocation();
        return;
      }

      const covering = findCoveringDownloadedRegion(
        offlineRegions,
        effectiveOrigin,
        destCoords,
      );

      if (!covering) {
        setNotice(
          'Destination is outside your downloaded map radius. Tap "Download Area" to drag & add that local area.',
        );
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        return;
      }

      setRoutingBusy(true);
      try {
        // 1. Try real road routing (OSRM) when online for true street-level turns
        let best = await fetchRoadRoute({
          origin: effectiveOrigin,
          destination: destCoords,
          profile: routingProfile,
          regionId: covering.id,
        });

        // 2. Seamlessly fall back to local offline routing graph when offline
        if (!best) {
          const graph = await loadLocalRoutingGraphForRegion(covering);
          navServiceRef.current.registerLocalGraph(graph);
          const routes = await navServiceRef.current.calculateOfflineRoutes({
            region: covering,
            origin: effectiveOrigin,
            destination: destCoords,
            profile: routingProfile,
          });
          best = routes[0] ?? null;
        }

        if (!best) {
          setNotice('No path found between these points.');
          return;
        }
        // Enter Google Maps-style Route Preview (do NOT start navigation or timer until Start is pressed)
        navServiceRef.current.stopNavigation();
        setDestinationQuery(destName);
        setInputFocused(false);
        Keyboard.dismiss();
        setActiveRoute(best, destName, destCoords);
        void Haptics.selectionAsync();
      } catch (err) {
        setNotice(
          err instanceof Error
            ? err.message
            : 'Unable to calculate route.',
        );
      } finally {
        setRoutingBusy(false);
      }
    },
    [
      acquireCurrentLocation,
      effectiveOrigin,
      hasDownloadedMap,
      offlineRegions,
      routingProfile,
      setActiveRoute,
    ],
  );

  // Start active turn-by-turn navigation & trip timer only when user taps "Start"
  const handleStartNavigation = useCallback(async () => {
    if (!activeRoute || !activeDestinationCoords) return;
    const destLabel = activeDestinationName ?? 'Destination';
    navServiceRef.current.startNavigation(
      activeRoute,
      activeDestinationCoords,
      destLabel,
    );
    setIsNavigating(true);
    setRecenterNonce((n) => n + 1);
    await ensureAutoTimerRunning(destLabel);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [
    activeDestinationCoords,
    activeDestinationName,
    activeRoute,
    ensureAutoTimerRunning,
    setIsNavigating,
  ]);

  // Debounced live place search inside downloaded regions when typing a destination
  useEffect(() => {
    const q = destinationQuery.trim();
    if (!inputFocused || !hasDownloadedMap || q.length < 2) {
      setOnlineCandidates([]);
      return;
    }
    const readyRegions = offlineRegions.filter((r) => r.navigationReady);
    if (readyRegions.length === 0) return;

    const combinedBbox = readyRegions.reduce(
      (acc, r) => ({
        minLat: Math.min(acc.minLat, r.bbox.minLat),
        minLng: Math.min(acc.minLng, r.bbox.minLng),
        maxLat: Math.max(acc.maxLat, r.bbox.maxLat),
        maxLng: Math.max(acc.maxLng, r.bbox.maxLng),
      }),
      { ...readyRegions[0]!.bbox },
    );

    const controller = new AbortController();
    const timer = setTimeout(() => {
      void searchPlacesOnline({
        query: q,
        bbox: combinedBbox,
        limit: 6,
        signal: controller.signal,
      }).then((hits) => {
        if (controller.signal.aborted) return;
        const filtered = hits
          .filter((h) => readyRegions.some((r) => isPointInsideBbox(h.coords, r.bbox)))
          .map((h) => ({
            id: h.id,
            name: h.name,
            subtitle: h.subtitle,
            coords: h.coords,
          }));
        setOnlineCandidates(filtered);
      });
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [destinationQuery, hasDownloadedMap, inputFocused, offlineRegions]);

  // Debounced place search when framing a new radius in downloadMode
  useEffect(() => {
    const q = areaSearchQuery.trim();
    if (!downloadMode || q.length < 2) {
      setAreaSearchResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void searchPlacesOnline({
        query: q,
        biasCenter: dragCenter ?? effectiveOrigin ?? undefined,
        limit: 5,
        signal: controller.signal,
      }).then((hits) => {
        if (!controller.signal.aborted) setAreaSearchResults(hits);
      });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [areaSearchQuery, downloadMode, dragCenter, effectiveOrigin]);

  // Local searchable candidates strictly inside downloaded offline regions
  const candidates = useMemo<CandidateDestination[]>(() => {
    if (!hasDownloadedMap) return [];
    const readyRegions = offlineRegions.filter((r) => r.navigationReady);
    const insideReady = (pt: Coordinates) =>
      readyRegions.some((r) => isPointInsideBbox(pt, r.bbox));

    const list: CandidateDestination[] = [];

    for (const sp of savedPlaces) {
      if (sp.deletedAt) continue;
      const coords = { latitude: sp.latitude, longitude: sp.longitude };
      if (!insideReady(coords)) continue;
      list.push({
        id: sp.id,
        name: sp.name,
        subtitle: sp.address ?? sp.label,
        coords,
      });
    }

    for (const poi of offlineDestinations) {
      const coords = { latitude: poi.latitude, longitude: poi.longitude };
      if (!insideReady(coords)) continue;
      list.push({
        id: poi.id,
        name: poi.name,
        subtitle: poi.address ?? poi.category,
        coords,
      });
    }

    const q = destinationQuery.trim().toLowerCase();
    const localMatches = !q
      ? list.slice(0, 6)
      : list
          .filter(
            (item) =>
              item.name.toLowerCase().includes(q) ||
              item.subtitle.toLowerCase().includes(q),
          )
          .slice(0, 6);

    if (!q || onlineCandidates.length === 0) return localMatches;
    const seen = new Set(localMatches.map((m) => m.name.toLowerCase()));
    const merged = [...localMatches];
    for (const hit of onlineCandidates) {
      if (!seen.has(hit.name.toLowerCase())) {
        seen.add(hit.name.toLowerCase());
        merged.push(hit);
      }
    }
    return merged.slice(0, 6);
  }, [
    destinationQuery,
    hasDownloadedMap,
    offlineDestinations,
    offlineRegions,
    onlineCandidates,
    savedPlaces,
  ]);

  useEffect(() => {
    if (!focusedPlaceId) return;
    const place = savedPlaces.find((p) => p.id === focusedPlaceId && !p.deletedAt);
    setFocusedPlaceId(null);
    if (place) {
      void routeToDestination(
        { latitude: place.latitude, longitude: place.longitude },
        place.name,
      );
    }
  }, [focusedPlaceId, routeToDestination, savedPlaces, setFocusedPlaceId]);

  const handleSubmitDestinationText = () => {
    if (!hasDownloadedMap) {
      setNotice('Download your local map first before choosing a destination.');
      return;
    }
    const parsedCoords = parseCoordinateQuery(destinationQuery);
    if (parsedCoords) {
      void routeToDestination(
        parsedCoords,
        `${parsedCoords.latitude.toFixed(4)}, ${parsedCoords.longitude.toFixed(4)}`,
      );
      return;
    }
    if (candidates[0]) {
      void routeToDestination(candidates[0].coords, candidates[0].name);
      return;
    }
    setNotice('Tap directly on the map inside your downloaded area to set your destination.');
  };

  const handleMapTap = (coords: Coordinates) => {
    if (downloadMode) return;
    if (!hasDownloadedMap) {
      setNotice('Download your local map area first.');
      return;
    }
    const label = `Pin (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)})`;
    void routeToDestination(coords, label);
  };

  // Watch live GPS while actively navigating (only after user taps Start)
  useEffect(() => {
    if (!activeRoute || !activeDestinationCoords || !isNavigating) return;
    let cancelled = false;
    let sub: Location.LocationSubscription | null = null;

    void Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 3000,
        distanceInterval: 5,
      },
      (pos) => {
        if (cancelled) return;
        const coords: Coordinates = {
          latitude: Number(pos.coords.latitude.toFixed(5)),
          longitude: Number(pos.coords.longitude.toFixed(5)),
        };
        setCurrentLocation(coords, pos.coords.accuracy ?? 15);

        const update = navServiceRef.current.updatePosition({
          latitude: coords.latitude,
          longitude: coords.longitude,
          altitude: pos.coords.altitude ?? null,
          altitudeAccuracy: pos.coords.altitudeAccuracy ?? null,
          accuracy: pos.coords.accuracy ?? 20,
          speed: pos.coords.speed ?? null,
          heading: pos.coords.heading ?? null,
          timestamp: pos.timestamp,
        });

        if (update.justArrived) {
          const destLabel = activeDestinationName ?? 'Destination';
          setNotice(`Arrived at ${destLabel}`);
          void notifyArrivalConfirmed(destLabel);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          navServiceRef.current.stopNavigation();
          setActiveRoute(null);

          const currentAct = useKipStore.getState().activeActivity;
          if (currentAct) {
            const now = Date.now();
            const proc = getActiveTrackProcessor();
            const m = proc?.getMetrics(now);
            void stopBackgroundTrackingSession().catch(() => {});
            saveCompletedActivity({
              ...currentAct,
              status: 'completed',
              endedAt: now,
              arrivedAtDestination: true,
              distanceMeters: m?.distanceMeters ?? currentAct.distanceMeters,
              elapsedDurationMs: m?.elapsedDurationMs ?? now - currentAct.startedAt,
              movingDurationMs: m?.movingDurationMs ?? now - currentAct.startedAt,
              averageSpeedMps: m?.averageSpeedMps ?? currentAct.averageSpeedMps,
              updatedAt: now,
            });
          }
        } else if (
          update.session?.isOffRoute &&
          Date.now() - lastOffRouteAlertAtRef.current > 30_000
        ) {
          lastOffRouteAlertAtRef.current = Date.now();
          setNotice('Off-route detected — stay inside your downloaded map radius.');
          void notifyOffRoute(update.session.remainingDistanceMeters);
        }
      },
    )
      .then((subscription) => {
        if (cancelled) {
          subscription.remove();
        } else {
          sub = subscription;
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [
    activeDestinationCoords,
    activeDestinationName,
    activeRoute,
    isNavigating,
    saveCompletedActivity,
    setActiveRoute,
    setCurrentLocation,
  ]);

  const handleClearRoute = () => {
    navServiceRef.current.stopNavigation();
    setIsNavigating(false);
    setActiveRoute(null);
    setDestinationQuery('');
    setNotice(null);
    void Haptics.selectionAsync();
  };

  const activeDragTarget =
    dragCenter ?? currentLocation ?? defaultRegionCenter ?? { latitude: 37.7749, longitude: -122.4194 };

  const previewBbox = useMemo(
    () =>
      downloadMode
        ? computeRadiusBoundingBox(activeDragTarget, radiusKm)
        : null,
    [activeDragTarget, downloadMode, radiusKm],
  );

  const sizeEst = useMemo(() => estimateRadiusPackBytes(radiusKm), [radiusKm]);

  const handleDownloadDraggedArea = async () => {
    if (downloading) return;
    setNotice(null);
    resetDownloadJob();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const region = await startDownload({
      center: activeDragTarget,
      radiusKm,
      label: `${radiusKm} km area around your map center`,
    });

    if (!region) {
      setNotice(
        useDownloadJob.getState().error ?? 'Map download failed. Try again.',
      );
      return;
    }

    setDownloadMode(false);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  // Hard gate fallback if user cleared all maps in settings
  if (!hasDownloadedMap && !downloadMode) {
    return (
      <View
        style={[
          styles.gateContainer,
          {
            backgroundColor: colors.background,
            paddingTop: insets.top + 24,
          },
        ]}
      >
        <View
          style={[
            styles.gateCard,
            {
              backgroundColor: colors.shell,
              borderColor: colors.border,
              borderBottomColor: colors.shellShadow,
            },
          ]}
        >
          <Text style={[KIP_TYPOGRAPHY.title1, { color: colors.text }]}>
            Local Map Required
          </Text>
          <Text
            style={[
              KIP_TYPOGRAPHY.body,
              { color: colors.textSecondary, marginTop: 8 },
            ]}
          >
            KIP does not accept destinations until you download your local map radius. Drag the map to your area and download a lightweight pack first.
          </Text>
          {downloading ? (
            <View style={{ marginTop: KIP_SPACING.lg, gap: 6 }}>
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  KIP_TABULAR_NUMS,
                  { color: colors.primary, fontWeight: '800' },
                ]}
              >
                Downloading offline map {downloadPct}%
              </Text>
              <View style={[styles.gateBar, { backgroundColor: colors.border }]}>
                <View
                  style={[
                    styles.gateBarFill,
                    { backgroundColor: colors.primary, width: `${downloadPct}%` },
                  ]}
                />
              </View>
              <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {jobLabel ?? 'The map download keeps running.'} You can wait here.
              </Text>
              <TactileButton
                label={cancelling ? 'Cancelling…' : 'Cancel Download'}
                variant="secondary"
                size="sm"
                fullWidth
                onPress={() => void cancelDownload()}
              />
            </View>
          ) : (
            <>
              {jobError ? (
                <Text
                  style={[
                    KIP_TYPOGRAPHY.footnote,
                    { color: colors.accent, marginTop: KIP_SPACING.md },
                  ]}
                >
                  {jobError}
                </Text>
              ) : null}
              <TactileButton
                label="Drag & Download Local Map"
                variant="primary"
                size="lg"
                fullWidth
                icon={<DownloadIcon size={18} color={colors.onPrimary} />}
                onPress={() => router.push('/onboarding')}
                style={{ marginTop: KIP_SPACING.lg }}
              />
            </>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Top Direct Cartridge Deck: Current Location -> Destination (or Drag Download Bar) */}
      <View
        style={[
          styles.topDeckWrap,
          { paddingTop: Math.max(insets.top + 8, 14) },
        ]}
      >
        {downloadMode ? (
          <View
            style={[
              styles.routeDeck,
              {
                backgroundColor: colors.shell,
                borderColor: colors.border,
                borderBottomColor: colors.shellShadow,
              },
            ]}
          >
            <View style={styles.dragHeaderRow}>
              <Text style={[KIP_TYPOGRAPHY.headline, { color: colors.text }]}>
                Drag or Search Area
              </Text>
              <TactilePressable
                onPress={() => {
                  setDownloadMode(false);
                  setAreaSearchQuery('');
                  setAreaSearchResults([]);
                }}
                accessibilityLabel="Cancel map download mode"
                contentStyle={styles.iconHit}
              >
                <CloseIcon size={18} color={colors.textSecondary} />
              </TactilePressable>
            </View>
            <View
              style={[
                styles.destInputRow,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <PinIcon size={15} color={colors.primary} />
              <TextInput
                value={areaSearchQuery}
                onChangeText={setAreaSearchQuery}
                placeholder="Search city or place to jump..."
                placeholderTextColor={colors.textTertiary}
                returnKeyType="search"
                accessibilityLabel="Search place to frame map radius"
                style={[KIP_TYPOGRAPHY.body, styles.destInput, { color: colors.text }]}
              />
              {areaSearchQuery.length > 0 ? (
                <TactilePressable
                  onPress={() => {
                    setAreaSearchQuery('');
                    setAreaSearchResults([]);
                  }}
                  accessibilityLabel="Clear area search"
                  contentStyle={styles.iconHit}
                >
                  <CloseIcon size={15} color={colors.textSecondary} />
                </TactilePressable>
              ) : null}
            </View>
            {areaSearchResults.length > 0 ? (
              <ScrollView
                keyboardShouldPersistTaps="handled"
                style={styles.suggestionsList}
              >
                {areaSearchResults.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      setDragCenter(item.coords);
                      setRecenterNonce((n) => n + 1);
                      setAreaSearchQuery(item.name);
                      setAreaSearchResults([]);
                      Keyboard.dismiss();
                      void Haptics.selectionAsync();
                    }}
                    style={({ pressed }) => [
                      styles.suggestionRow,
                      {
                        backgroundColor: pressed
                          ? colors.surfacePressed
                          : colors.surface,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <PinIcon size={14} color={colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          KIP_TYPOGRAPHY.subhead,
                          { color: colors.text, fontWeight: '700' },
                        ]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      <Text
                        style={[
                          KIP_TYPOGRAPHY.caption,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {item.subtitle}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
            <KipRadiusSlider
              value={radiusKm}
              min={RADIUS_MIN_KM}
              max={RADIUS_MAX_KM}
              disabled={downloading}
              onChange={setRadiusKm}
            />
            {jobError ? (
              <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.accent }]}>
                {jobError}
              </Text>
            ) : null}
            <View style={styles.radiusInlineRow}>
              <Text
                style={[
                  KIP_TYPOGRAPHY.footnote,
                  KIP_TABULAR_NUMS,
                  { color: colors.textSecondary },
                ]}
              >
                {radiusKm} km · {sizeEst.labelMb}
              </Text>
              <TactileButton
                label={
                  downloading
                    ? `Downloading ${downloadPct}%`
                    : `Save (${sizeEst.labelMb})`
                }
                variant="primary"
                size="sm"
                loading={downloading}
                onPress={() => void handleDownloadDraggedArea()}
                style={{ flex: 1.3 }}
              />
            </View>
          </View>
        ) : (
          <View
            style={[
              styles.routeDeck,
              {
                backgroundColor: colors.shell,
                borderColor: colors.border,
                borderBottomColor: colors.shellShadow,
              },
            ]}
          >
            {/* Row 1: KIP Favicon Brand + Automatic Current Location */}
            <View style={styles.originRow}>
              <Image source={KIP_FAVICON} style={styles.navFavicon} />
              <View
                style={[styles.originDot, { backgroundColor: colors.primary }]}
              />
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  KIP_TABULAR_NUMS,
                  { color: colors.text, fontWeight: '700', flex: 1 },
                ]}
                numberOfLines={1}
              >
                {locating
                  ? 'Current Location (Locating...)'
                  : currentLocation
                    ? `Current Location (${currentLocation.latitude.toFixed(4)}, ${currentLocation.longitude.toFixed(4)})`
                    : 'Current Location (Map Center)'}
              </Text>
              <TactilePressable
                onPress={() => void acquireCurrentLocation()}
                haptic="light"
                accessibilityLabel="Refresh current GPS location"
                contentStyle={styles.miniActionBtn}
              >
                <GpsIcon size={16} color={colors.primary} />
              </TactilePressable>
              <TactilePressable
                onPress={() => {
                  setDragCenter(effectiveOrigin);
                  setDownloadMode(true);
                }}
                haptic="light"
                accessibilityLabel="Drag and download another local map area"
                contentStyle={[
                  styles.miniPillBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <DownloadIcon size={14} color={colors.primary} />
                <Text
                  style={[
                    KIP_TYPOGRAPHY.caption,
                    { color: colors.text, fontWeight: '800' },
                  ]}
                >
                  AREA
                </Text>
              </TactilePressable>
            </View>

            {/* Row 2: -> Destination (Simple & Direct) */}
            <View
              style={[
                styles.destInputRow,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <ArrowRightIcon size={16} color={colors.accent} />
              <TextInput
                value={destinationQuery}
                onChangeText={(txt) => {
                  setDestinationQuery(txt);
                  setNotice(null);
                }}
                onFocus={() => setInputFocused(true)}
                onSubmitEditing={handleSubmitDestinationText}
                returnKeyType="go"
                placeholder="Destination (or tap map)"
                placeholderTextColor={colors.textTertiary}
                accessibilityLabel="Destination"
                style={[
                  KIP_TYPOGRAPHY.body,
                  styles.destInput,
                  { color: colors.text },
                ]}
              />
              {destinationQuery.length > 0 || activeRoute ? (
                <TactilePressable
                  onPress={handleClearRoute}
                  accessibilityLabel="Clear destination"
                  contentStyle={styles.iconHit}
                >
                  <CloseIcon size={16} color={colors.textSecondary} />
                </TactilePressable>
              ) : null}
            </View>

            {/* Clean Inline Suggestions from Downloaded Local Radius */}
            {inputFocused && candidates.length > 0 && !activeRoute ? (
              <ScrollView
                keyboardShouldPersistTaps="handled"
                style={styles.suggestionsList}
              >
                {candidates.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => void routeToDestination(item.coords, item.name)}
                    style={({ pressed }) => [
                      styles.suggestionRow,
                      {
                        backgroundColor: pressed
                          ? colors.surfacePressed
                          : colors.surface,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <PinIcon size={15} color={colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          KIP_TYPOGRAPHY.subhead,
                          { color: colors.text, fontWeight: '700' },
                        ]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      <Text
                        style={[
                          KIP_TYPOGRAPHY.caption,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {item.subtitle}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}

            {(jobError ?? notice) ? (
              <Text
                style={[
                  KIP_TYPOGRAPHY.footnote,
                  { color: colors.accent, marginTop: 2 },
                ]}
              >
                {jobError ?? notice}
              </Text>
            ) : null}
          </View>
        )}
      </View>

      {/* Full Interactive Map Stage */}
      <View style={styles.mapStage}>
        <KipMapCanvas
          currentLocation={currentLocation}
          destinationCoords={activeDestinationCoords}
          savedPlaces={savedPlaces}
          activeRoute={activeRoute}
          previewBbox={previewBbox}
          cameraCenter={downloadMode ? activeDragTarget : effectiveOrigin}
          zoomLevel={
            downloadMode
              ? radiusKm <= 5
                ? 12.2
                : radiusKm <= 15
                  ? 10.7
                  : 9.7
              : undefined
          }
          recenterNonce={recenterNonce}
          offlineStyle={offlineStyle}
          onCenterChange={downloadMode ? setDragCenter : undefined}
          onMapTap={handleMapTap}
        />

        {downloadMode ? (
          <View pointerEvents="none" style={styles.reticleCenter}>
            <FrameAreaIcon size={28} color={colors.primary} strokeWidth={2.2} />
          </View>
        ) : null}

        {downloading ? (
          <DownloadProgressTile
            progressPct={downloadPct}
            label={jobLabel ?? `${radiusKm} km area`}
            note={
              jobNotice ??
              'You can switch apps. The download keeps running in the background.'
            }
            cancelling={cancelling}
            onCancel={() => void cancelDownload()}
          />
        ) : null}

        {/* Route Preview (with Start button) or Active Navigation Strip */}
        {activeRoute && !downloadMode ? (
          <View
            style={[
              styles.activeRouteStrip,
              {
                backgroundColor: colors.shell,
                borderColor: colors.border,
                borderBottomColor: colors.shellShadow,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  { color: colors.primary, letterSpacing: 0.5 },
                ]}
                numberOfLines={1}
              >
                {isNavigating ? 'NAVIGATING → ' : 'ROUTE PREVIEW → '}
                {(activeDestinationName ?? 'DESTINATION').toUpperCase()}
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.title2,
                  KIP_TABULAR_NUMS,
                  { color: colors.text, marginTop: 2 },
                ]}
              >
                {formatDistance(activeRoute.distanceMeters, units)} ·{' '}
                {Math.max(1, Math.round(activeRoute.durationSeconds / 60))} min
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  {
                    color: activeRoute.calculatedOffline ? colors.accent : colors.primary,
                    marginTop: 2,
                  },
                ]}
                numberOfLines={1}
              >
                {activeRoute.calculatedOffline
                  ? 'OFFLINE ESTIMATE · GRID ROUTE'
                  : 'ROAD ROUTE · TURN-BY-TURN'}
              </Text>
              {activeRoute.maneuvers[0] ? (
                <Text
                  style={[
                    KIP_TYPOGRAPHY.footnote,
                    { color: colors.textSecondary, marginTop: 2 },
                  ]}
                  numberOfLines={1}
                >
                  {activeRoute.maneuvers[0].instruction}
                </Text>
              ) : null}
            </View>

            {isNavigating ? (
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <Pressable
                  onPress={() => router.push('/(tabs)/record')}
                  accessibilityRole="button"
                  accessibilityLabel={`Trip timer running ${formatDuration(liveTimerMs)}. Open Timer`}
                  style={[
                    styles.liveTimerBadge,
                    { backgroundColor: colors.primary },
                  ]}
                >
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.subhead,
                      KIP_TABULAR_NUMS,
                      { color: colors.onPrimary, fontWeight: '800' },
                    ]}
                  >
                    {formatDuration(liveTimerMs)}
                  </Text>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.caption,
                      { color: colors.primaryContainer, fontSize: 10 },
                    ]}
                  >
                    TIMER
                  </Text>
                </Pressable>
                <TactileButton
                  label="End"
                  variant="secondary"
                  size="sm"
                  icon={<StopIcon size={12} color={colors.text} />}
                  onPress={handleClearRoute}
                />
              </View>
            ) : (
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <TactileButton
                  label={routingBusy ? 'Loading...' : 'Start'}
                  variant="primary"
                  size="md"
                  loading={routingBusy}
                  icon={<PlayIcon size={15} color={colors.onPrimary} />}
                  onPress={() => void handleStartNavigation()}
                />
                <TactileButton
                  label="Cancel"
                  variant="secondary"
                  size="sm"
                  onPress={handleClearRoute}
                />
              </View>
            )}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gateContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: KIP_SPACING.lg,
  },
  gateCard: {
    borderRadius: KIP_RADII.xl,
    borderWidth: KIP_BORDER_WIDTH,
    borderBottomWidth: 4,
    padding: KIP_SPACING.xl,
  },
  gateBar: {
    height: 10,
    borderRadius: 6,
    overflow: 'hidden',
  },
  gateBarFill: {
    height: 10,
  },
  topDeckWrap: {
    paddingHorizontal: KIP_SPACING.md,
    paddingBottom: KIP_SPACING.sm,
    zIndex: 10,
  },
  routeDeck: {
    borderRadius: KIP_RADII.lg,
    borderWidth: KIP_BORDER_WIDTH,
    borderBottomWidth: 3.5,
    padding: 12,
    gap: 8,
  },
  originRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  navFavicon: {
    width: 28,
    height: 28,
    borderRadius: 8,
  },
  originDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  miniActionBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniPillBtn: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: KIP_RADII.sm,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  destInputRow: {
    minHeight: KIP_TOUCH_TARGET,
    borderRadius: KIP_RADII.md,
    borderWidth: KIP_BORDER_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  destInput: {
    flex: 1,
    paddingVertical: 8,
  },
  iconHit: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionsList: {
    maxHeight: 168,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: KIP_RADII.sm,
    borderWidth: 1,
    marginTop: 4,
  },
  dragHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  radiusInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  smallRadiusBtn: {
    flex: 0.75,
    minHeight: 40,
    borderRadius: KIP_RADII.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapStage: {
    flex: 1,
    marginHorizontal: KIP_SPACING.md,
    marginBottom: KIP_SPACING.sm,
    borderRadius: KIP_RADII.lg,
    overflow: 'hidden',
    borderWidth: KIP_BORDER_WIDTH,
    borderColor: 'rgba(19, 28, 24, 0.16)',
    position: 'relative',
  },
  reticleCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeRouteStrip: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    borderRadius: KIP_RADII.lg,
    borderWidth: KIP_BORDER_WIDTH,
    borderBottomWidth: 3.5,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  liveTimerBadge: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: KIP_RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
