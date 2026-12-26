import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Image,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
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
  BikeIcon,
  CarIcon,
  CloseIcon,
  DownloadIcon,
  FrameAreaIcon,
  GpsIcon,
  PinIcon,
  PlayIcon,
  StopIcon,
  WalkIcon,
} from '../../src/components/KipIcons';
import { TactileButton, TactilePressable } from '../../src/components/KipUI';
import { KipMapCanvas } from '../../src/components/KipMapCanvas';
import { OfflineNavigationService } from '../../src/features/navigation/navigationService';
import { fetchRoadRoutes } from '../../src/features/navigation/roadRouter';
import { computeLiveNavProgress, haversineMeters } from '../../src/features/navigation/liveNavProgress';
import { getOfflineDaylightInfo } from '../../src/features/navigation/sunTimes';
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
  distanceMeters?: number | null;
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
  const gpsAccuracyMeters = useKipStore((s) => s.gpsAccuracyMeters);
  const isOffline = useKipStore((s) => s.isOffline);
  const setCurrentLocation = useKipStore((s) => s.setCurrentLocation);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const upsertOfflineRegion = useKipStore((s) => s.upsertOfflineRegion);
  const offlineDestinations = useKipStore((s) => s.offlineDestinations);
  const savedPlaces = useKipStore((s) => s.savedPlaces);
  const addSavedPlace = useKipStore((s) => s.addSavedPlace);
  const removeSavedPlace = useKipStore((s) => s.removeSavedPlace);
  const focusedPlaceId = useKipStore((s) => s.focusedPlaceId);
  const setFocusedPlaceId = useKipStore((s) => s.setFocusedPlaceId);
  const pendingDestination = useKipStore((s) => s.pendingDestination);
  const setPendingDestination = useKipStore((s) => s.setPendingDestination);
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
  const updateSettings = useKipStore((s) => s.updateSettings);
  const defaultVisibility = useKipStore((s) => s.settings.defaultActivityVisibility);
  const userId = useKipStore((s) => (s.user.isGuest ? null : s.user.id));

  const [destinationQuery, setDestinationQuery] = useState(
    activeDestinationName ?? '',
  );
  const [inputFocused, setInputFocused] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [resetHeadingNonce, setResetHeadingNonce] = useState(0);
  const [pinMode, setPinMode] = useState(false);
  const [includeStops, setIncludeStops] = useState(true);
  const [waypoints, setWaypoints] = useState<
    Array<{ id: string; name: string; coords: Coordinates }>
  >([]);
  const [renameStopTarget, setRenameStopTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [renameStopText, setRenameStopText] = useState('');

  // Auto-dismiss transient notices after 3.5s so they never linger on screen
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);
  const [saveModalTarget, setSaveModalTarget] = useState<{
    defaultName: string;
    coords: Coordinates;
  } | null>(null);
  const [savePlaceName, setSavePlaceName] = useState('');
  const [savePlaceLabel, setSavePlaceLabel] = useState<'home' | 'work' | 'custom'>('custom');
  const [liveTimerMs, setLiveTimerMs] = useState(0);
  const lastOffRouteAlertAtRef = useRef(0);

  // Inline draggable radius download mode (for adding a new local area anytime)
  const [downloadMode, setDownloadMode] = useState(false);
  const [dragCenter, setDragCenter] = useState<Coordinates | null>(null);
  const mapCenterRef = useRef<Coordinates | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(RADIUS_DEFAULT_KM);
  const [areaSearchQuery, setAreaSearchQuery] = useState('');
  const [areaSearchResults, setAreaSearchResults] = useState<PlaceSearchResult[]>([]);
  const [onlineCandidates, setOnlineCandidates] = useState<CandidateDestination[]>([]);
  const [routeAlternatives, setRouteAlternatives] = useState<
    NonNullable<typeof activeRoute>[]
  >([]);
  const [routingBusy, setRoutingBusy] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const lastSpokenRef = useRef<string | null>(null);
  const lastRerouteAtRef = useRef(0);
  const [tripSummary, setTripSummary] = useState<{
    destinationName: string;
    destinationCoords: Coordinates | null;
    distanceMeters: number;
    durationMs: number;
    saved: boolean;
  } | null>(null);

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

  const daylightInfo = useMemo(
    () =>
      effectiveOrigin
        ? getOfflineDaylightInfo(effectiveOrigin.latitude, effectiveOrigin.longitude)
        : null,
    [effectiveOrigin],
  );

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

  // Continuous live GPS updates while actively navigating (works 100% offline)
  useEffect(() => {
    if (!isNavigating) return;
    let cancelled = false;
    let sub: Location.LocationSubscription | null = null;
    void Location.requestForegroundPermissionsAsync()
      .then(({ status }) => {
        if (cancelled || status !== 'granted') return null;
        return Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.BestForNavigation,
            timeInterval: 2000,
            distanceInterval: 5,
          },
          (pos) => {
            if (cancelled) return;
            setCurrentLocation(
              {
                latitude: Number(pos.coords.latitude.toFixed(5)),
                longitude: Number(pos.coords.longitude.toFixed(5)),
              },
              pos.coords.accuracy ?? 10,
            );
          },
        );
      })
      .then((watcher) => {
        if (cancelled) {
          watcher?.remove();
        } else {
          sub = watcher;
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [isNavigating, setCurrentLocation]);

  const liveNav = useMemo(
    () =>
      activeRoute
        ? computeLiveNavProgress(currentLocation, activeRoute, activeDestinationName)
        : null,
    [activeDestinationName, activeRoute, currentLocation],
  );

  // Offline spoken turn-by-turn guidance via native device TTS (expo-speech)
  useEffect(() => {
    if (!isNavigating || !voiceEnabled || !liveNav?.activeInstruction) {
      if (!isNavigating) {
        lastSpokenRef.current = null;
        try {
          void Speech.stop();
        } catch {
          // ignore on unsupported simulators
        }
      }
      return;
    }

    const spokenKey = liveNav.arrived
      ? `arrived:${liveNav.activeInstruction}`
      : liveNav.activeInstruction;

    if (lastSpokenRef.current === spokenKey) return;
    lastSpokenRef.current = spokenKey;

    const spokenText =
      !liveNav.arrived &&
      liveNav.distanceToNextTurnMeters != null &&
      liveNav.distanceToNextTurnMeters >= 30
        ? `In ${formatDistance(liveNav.distanceToNextTurnMeters, units)}, ${liveNav.activeInstruction}`
        : liveNav.activeInstruction;

    try {
      void Speech.stop();
      Speech.speak(spokenText, { rate: 1.0, pitch: 1.0 });
    } catch {
      // ignore on unsupported simulators
    }
  }, [isNavigating, liveNav, units, voiceEnabled]);

  // Intercept Android hardware back to dismiss one overlay at a time (never undo everything at once)
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (inputFocused) {
        setInputFocused(false);
        Keyboard.dismiss();
        return true;
      }
      if (pinMode) {
        setPinMode(false);
        return true;
      }
      if (downloadMode) {
        setDownloadMode(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [downloadMode, inputFocused, pinMode]);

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
      const mappedActivityType =
        routingProfile === 'cycling' || routingProfile === 'driving'
          ? 'cycling'
          : 'walking';
      const record: ActivityRecord = {
        id: actId,
        userId,
        title: `To ${destLabel}`,
        type: mappedActivityType,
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
    async (
      destCoords: Coordinates,
      destName: string,
      options?: {
        preserveNavigation?: boolean;
        profileOverride?: 'walking' | 'cycling' | 'driving';
        stopsOverride?: Array<{ id: string; name: string; coords: Coordinates }>;
      },
    ) => {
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

      const activeProfile = options?.profileOverride ?? routingProfile;
      const effectiveStops =
        options?.stopsOverride !== undefined
          ? options.stopsOverride
          : includeStops
            ? waypoints
            : [];
      setRoutingBusy(true);
      try {
        // 1. Try real road routing (OSRM) with alternatives, sorted shortest-first
        let routes = await fetchRoadRoutes({
          origin: effectiveOrigin,
          destination: destCoords,
          waypoints:
            effectiveStops.length > 0
              ? effectiveStops.map((s) => s.coords)
              : undefined,
          profile: activeProfile,
          regionId: covering.id,
        });

        // 2. Seamlessly fall back to local offline routing graph when offline
        if (routes.length === 0) {
          const graph = await loadLocalRoutingGraphForRegion(covering);
          navServiceRef.current.registerLocalGraph(graph);
          const rawOffline = await navServiceRef.current.calculateOfflineRoutes({
            region: covering,
            origin: effectiveOrigin,
            destination: destCoords,
            profile: activeProfile,
          });
          // Ensure realistic ETA per travel mode (walking ~4.9 km/h, cycling ~15 km/h, driving ~40 km/h)
          const speedMps =
            activeProfile === 'walking'
              ? 1.35
              : activeProfile === 'cycling'
                ? 4.2
                : 11.0;
          routes = rawOffline.map((r) => ({
            ...r,
            profile: activeProfile,
            durationSeconds: Math.max(60, Math.round(r.distanceMeters / speedMps)),
          }));
          routes.sort((a, b) => a.distanceMeters - b.distanceMeters);
        }

        const best = routes[0] ?? null;
        if (!best) {
          setNotice('No path found between these points.');
          return;
        }
        setRouteAlternatives(routes.slice(0, 3));
        if (!options?.preserveNavigation) {
          // Enter Google Maps-style Route Preview (do NOT start navigation or timer until Start is pressed)
          navServiceRef.current.stopNavigation();
        }
        setDestinationQuery(destName);
        setInputFocused(false);
        Keyboard.dismiss();
        setActiveRoute(best, destName, destCoords, Boolean(options?.preserveNavigation));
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
      includeStops,
      offlineRegions,
      routingProfile,
      setActiveRoute,
      waypoints,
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
        biasCenter: effectiveOrigin ?? undefined,
        limit: 8,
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
    const withDist = (item: CandidateDestination): CandidateDestination => ({
      ...item,
      distanceMeters: effectiveOrigin
        ? Math.round(haversineMeters(effectiveOrigin, item.coords))
        : null,
    });
    const sortByDist = (a: CandidateDestination, b: CandidateDestination) =>
      (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity);

    const localMatches = (!q
      ? list
      : list.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            item.subtitle.toLowerCase().includes(q),
        )
    )
      .map(withDist)
      .sort(sortByDist)
      .slice(0, 6);

    if (!q || onlineCandidates.length === 0) return localMatches;
    const seen = new Set(localMatches.map((m) => m.name.toLowerCase()));
    const merged = [...localMatches];
    for (const hit of onlineCandidates) {
      if (!seen.has(hit.name.toLowerCase())) {
        seen.add(hit.name.toLowerCase());
        merged.push(withDist(hit));
      }
    }
    return merged.sort(sortByDist).slice(0, 8);
  }, [
    destinationQuery,
    effectiveOrigin,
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

  // Consume destination handoff from Guide chat cards
  useEffect(() => {
    if (!pendingDestination) return;
    const target = pendingDestination;
    setPendingDestination(null);
    void routeToDestination(target.coords, target.name);
  }, [pendingDestination, routeToDestination, setPendingDestination]);

  // Offline auto-rerouting when >60m off-route during active navigation
  useEffect(() => {
    if (
      !isNavigating ||
      !activeRoute ||
      !activeDestinationCoords ||
      !liveNav ||
      liveNav.arrived ||
      liveNav.offRouteDistanceMeters <= 60
    ) {
      return;
    }
    const now = Date.now();
    if (now - lastRerouteAtRef.current < 15_000) return;
    lastRerouteAtRef.current = now;
    setNotice('Off route — recalculating...');
    void routeToDestination(
      activeDestinationCoords,
      activeDestinationName ?? 'Destination',
      { preserveNavigation: true },
    );
  }, [
    activeDestinationCoords,
    activeDestinationName,
    activeRoute,
    isNavigating,
    liveNav,
    routeToDestination,
  ]);

  const openSavePlaceModal = useCallback((defaultName: string, coords: Coordinates) => {
    const cleanDefault = defaultName.startsWith('Pin (') ? '' : defaultName;
    setSavePlaceName(cleanDefault);
    setSavePlaceLabel('custom');
    setSaveModalTarget({ defaultName, coords });
  }, []);

  const confirmSavePlace = useCallback(() => {
    if (!saveModalTarget) return;
    const finalName =
      savePlaceName.trim() ||
      (savePlaceLabel === 'home'
        ? 'Home'
        : savePlaceLabel === 'work'
          ? 'Work'
          : saveModalTarget.defaultName);
    const exists = savedPlaces.some(
      (p) => !p.deletedAt && p.name.toLowerCase() === finalName.toLowerCase(),
    );
    if (exists) {
      setNotice(`${finalName} is already saved.`);
      setSaveModalTarget(null);
      return;
    }
    const now = Date.now();
    addSavedPlace({
      id: `place_${now}`,
      userId,
      name: finalName,
      label: savePlaceLabel,
      latitude: saveModalTarget.coords.latitude,
      longitude: saveModalTarget.coords.longitude,
      address: null,
      notes: 'Saved from Map',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setNotice(`Saved "${finalName}" to Places.`);
    setSaveModalTarget(null);
  }, [addSavedPlace, saveModalTarget, savePlaceLabel, savePlaceName, savedPlaces, userId]);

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
    // Tapping the map while search is open dismisses search cleanly
    if (inputFocused) {
      setInputFocused(false);
      Keyboard.dismiss();
      return;
    }
    // Lock destination while navigating or in download mode
    if (downloadMode || isNavigating) return;
    // In Pin Mode, tapping the map adds a named stop pin directly
    if (pinMode) {
      const stopNum = waypoints.length + 1;
      setWaypoints((prev) => [
        ...prev,
        { id: `stop_${Date.now()}`, name: `Stop ${stopNum}`, coords },
      ]);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      return;
    }
    if (activeRoute) return;
    if (!hasDownloadedMap) {
      setNotice('Download your local map area first.');
      return;
    }
    // Snap to nearest offline landmark within 200 m so taps show real names instead of raw coordinates
    let nearestLandmark: { name: string; dist: number } | null = null;
    for (const poi of offlineDestinations) {
      const d = haversineMeters(coords, {
        latitude: poi.latitude,
        longitude: poi.longitude,
      });
      if (d <= 200 && (!nearestLandmark || d < nearestLandmark.dist)) {
        nearestLandmark = { name: poi.name, dist: d };
      }
    }
    const label =
      nearestLandmark?.name ??
      `Pin (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)})`;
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
    setRouteAlternatives([]);
    setWaypoints([]);
    setPinMode(false);
    setDestinationQuery('');
    setInputFocused(false);
    Keyboard.dismiss();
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
      {/* 100% Full-Bleed Edge-to-Edge Map Canvas (Google Maps / Waze Style) */}
      <KipMapCanvas
        currentLocation={currentLocation}
        destinationCoords={activeDestinationCoords}
        waypoints={waypoints.map((w) => w.coords)}
        savedPlaces={savedPlaces}
        activeRoute={activeRoute}
        previewBbox={previewBbox}
        cameraCenter={downloadMode ? activeDragTarget : effectiveOrigin}
        zoomLevel={
          downloadMode
            ? Math.max(
                3.5,
                Math.min(
                  13.2,
                  Number((Math.log2(40_000 / Math.max(1, radiusKm * 3.2))).toFixed(1)),
                ),
              )
            : undefined
        }
        recenterNonce={recenterNonce}
        resetHeadingNonce={resetHeadingNonce}
        offlineStyle={offlineStyle}
        navigationMode={isNavigating}
        onCenterChange={(c) => {
          mapCenterRef.current = c;
          if (downloadMode) setDragCenter(c);
        }}
        onMapTap={handleMapTap}
      />

      {downloadMode ? (
        <View pointerEvents="none" style={styles.reticleCenter}>
          <FrameAreaIcon size={28} color={colors.primary} strokeWidth={2.2} />
        </View>
      ) : null}

      {/* Top Floating Chrome: Active Turn Banner OR Search Pill OR Area Download Card */}
      <View
        pointerEvents="box-none"
        style={[
          styles.topOverlay,
          { paddingTop: Math.max(insets.top + KIP_SPACING.sm, KIP_SPACING.lg) },
        ]}
      >
        {downloadMode ? (
          <View
            style={[
              styles.floatingCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.dragHeaderRow}>
              <Text style={[KIP_TYPOGRAPHY.headline, { color: colors.text }]}>
                Download Offline Area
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
                styles.inlineSearchRow,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                },
              ]}
            >
              <PinIcon size={15} color={colors.primary} />
              <TextInput
                value={areaSearchQuery}
                onChangeText={setAreaSearchQuery}
                placeholder="Jump to city or place..."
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
                {areaSearchResults.map((item, idx) => (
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
                        backgroundColor: pressed ? colors.surfacePressed : 'transparent',
                        borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                        borderTopColor: colors.separator,
                      },
                    ]}
                  >
                    <PinIcon size={15} color={colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[KIP_TYPOGRAPHY.subhead, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      <Text
                        style={[KIP_TYPOGRAPHY.footnote, { color: colors.textSecondary }]}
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
        ) : isNavigating && activeRoute ? (
          /* Google Maps / Waze Active Turn-by-Turn Banner */
          <View
            style={[
              styles.turnBanner,
              { backgroundColor: colors.primary },
            ]}
          >
            <View style={styles.turnIconBadge}>
              <ArrowRightIcon size={22} color={colors.onPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[KIP_TYPOGRAPHY.title2, { color: colors.onPrimary }]}
                numberOfLines={2}
              >
                {liveNav?.activeInstruction ??
                  activeRoute.maneuvers[0]?.instruction ??
                  `Head toward ${activeDestinationName ?? 'Destination'}`}
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.footnote,
                  KIP_TABULAR_NUMS,
                  { color: colors.primaryContainer, marginTop: 2 },
                ]}
                numberOfLines={1}
              >
                {liveNav?.arrived
                  ? 'Destination reached'
                  : liveNav?.distanceToNextTurnMeters != null &&
                      liveNav.distanceToNextTurnMeters > 0
                    ? `In ${formatDistance(liveNav.distanceToNextTurnMeters, units)} · ${activeDestinationName ?? 'Destination'}`
                    : `To ${activeDestinationName ?? 'Destination'}`}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setVoiceEnabled((prev) => {
                  const next = !prev;
                  if (!next) {
                    try {
                      void Speech.stop();
                    } catch {
                      // ignore
                    }
                  }
                  return next;
                });
              }}
              accessibilityRole="button"
              accessibilityLabel={voiceEnabled ? 'Mute voice guidance' : 'Unmute voice guidance'}
              style={styles.voiceTogglePill}
            >
              <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.onPrimary }]}>
                {voiceEnabled ? 'VOICE' : 'MUTED'}
              </Text>
            </Pressable>
          </View>
        ) : (
          /* Single Clean Floating Search Pill (Google Maps Style) */
          <View>
            <View
              style={[
                styles.searchPill,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <Image source={KIP_FAVICON} style={styles.navFavicon} />
              <TextInput
                value={destinationQuery}
                onChangeText={(txt) => {
                  setDestinationQuery(txt);
                  setNotice(null);
                }}
                onFocus={() => setInputFocused(true)}
                onSubmitEditing={handleSubmitDestinationText}
                returnKeyType="go"
                placeholder="Search destination or tap map"
                placeholderTextColor={colors.textTertiary}
                accessibilityLabel="Destination"
                style={[
                  KIP_TYPOGRAPHY.body,
                  styles.destInput,
                  { color: colors.text },
                ]}
              />
              {destinationQuery.trim().length > 0 && !activeRoute ? (
                <Pressable
                  onPress={handleSubmitDestinationText}
                  accessibilityRole="button"
                  accessibilityLabel="Route to searched destination"
                  style={[
                    styles.searchRouteBtn,
                    { backgroundColor: colors.primary },
                  ]}
                >
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.caption,
                      { color: colors.onPrimary },
                    ]}
                  >
                    Route
                  </Text>
                </Pressable>
              ) : null}
              {destinationQuery.length > 0 || activeRoute ? (
                <TactilePressable
                  onPress={handleClearRoute}
                  accessibilityLabel="Clear destination"
                  contentStyle={styles.iconHit}
                >
                  <CloseIcon size={17} color={colors.textSecondary} />
                </TactilePressable>
              ) : null}
            </View>

            {/* Quick Saved Places & Offline POI Category Chips */}
            {!activeRoute && !inputFocused ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.savedChipsRow}
              >
                {waypoints.length > 0 ? (
                  <Pressable
                    onPress={() => {
                      setWaypoints([]);
                      setNotice('Cleared pinned stops.');
                    }}
                    style={[
                      styles.savedChip,
                      {
                        backgroundColor: colors.dangerMuted,
                        borderColor: colors.danger,
                      },
                    ]}
                  >
                    <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.danger }]}>
                      Clear Pins ({waypoints.length})
                    </Text>
                  </Pressable>
                ) : null}
                {[...savedPlaces]
                  .filter((p) => !p.deletedAt)
                  .sort((a, b) => {
                    const rank = (lbl: string) =>
                      lbl === 'home' ? 0 : lbl === 'work' ? 1 : 2;
                    return rank(a.label) - rank(b.label);
                  })
                  .slice(0, 5)
                  .map((place) => (
                    <Pressable
                      key={place.id}
                      onPress={() =>
                        void routeToDestination(
                          { latitude: place.latitude, longitude: place.longitude },
                          place.name,
                          { stopsOverride: includeStops ? waypoints : [] },
                        )
                      }
                      onLongPress={() => {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        Alert.alert(place.name, 'Manage this saved place.', [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Delete',
                            style: 'destructive',
                            onPress: () => removeSavedPlace(place.id),
                          },
                        ]);
                      }}
                      style={({ pressed }) => [
                        styles.savedChip,
                        {
                          backgroundColor: pressed
                            ? colors.surfacePressed
                            : colors.surface,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <PinIcon size={13} color={colors.primary} />
                      <Text
                        style={[KIP_TYPOGRAPHY.footnote, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {place.name}
                      </Text>
                    </Pressable>
                  ))}
                <Pressable
                  onPress={() => {
                    const gpsStr = currentLocation
                      ? `${currentLocation.latitude.toFixed(5)}, ${currentLocation.longitude.toFixed(5)}`
                      : 'GPS unavailable';
                    const nearestEmergency = currentLocation
                      ? offlineDestinations
                          .filter((d) =>
                            /hospital|clinic|police|pharmacy|fire/i.test(
                              `${d.name} ${d.category}`,
                            ),
                          )
                          .map((d) => ({
                            ...d,
                            dist: haversineMeters(currentLocation, {
                              latitude: d.latitude,
                              longitude: d.longitude,
                            }),
                          }))
                          .sort((a, b) => a.dist - b.dist)[0]
                      : null;

                    const summary = nearestEmergency
                      ? `Your GPS: ${gpsStr}\nNearest help: ${nearestEmergency.name} (${formatDistance(nearestEmergency.dist, units)})`
                      : `Your GPS: ${gpsStr}\nNo offline hospital/police indexed nearby.`;

                    Alert.alert('Offline SOS', summary, [
                      { text: 'Close', style: 'cancel' },
                      {
                        text: 'Share GPS',
                        onPress: () => {
                          void Share.share({
                            message: `SOS — My current GPS location: ${gpsStr} (https://maps.google.com/?q=${gpsStr.replace(/\s+/g, '')})`,
                          }).catch(() => {});
                        },
                      },
                      ...(nearestEmergency
                        ? [
                            {
                              text: 'Route to Help',
                              onPress: () =>
                                void routeToDestination(
                                  {
                                    latitude: nearestEmergency.latitude,
                                    longitude: nearestEmergency.longitude,
                                  },
                                  nearestEmergency.name,
                                ),
                            },
                          ]
                        : []),
                    ]);
                  }}
                  style={({ pressed }) => [
                    styles.savedChip,
                    {
                      backgroundColor: pressed ? colors.danger : colors.surface,
                      borderColor: colors.danger,
                    },
                  ]}
                >
                  <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.danger }]}>
                    SOS
                  </Text>
                </Pressable>
                {(['Food', 'Hospital', 'Gas', 'Park'] as const).map((cat) => (
                  <Pressable
                    key={cat}
                    onPress={() => {
                      setDestinationQuery(cat);
                      setInputFocused(true);
                    }}
                    style={({ pressed }) => [
                      styles.savedChip,
                      {
                        backgroundColor: pressed
                          ? colors.surfacePressed
                          : colors.surface,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[KIP_TYPOGRAPHY.footnote, { color: colors.textSecondary }]}
                    >
                      {cat}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}

            {/* Clean Elevated Suggestions Dropdown (Hairline Dividers, Zero Nested Boxes) */}
            {inputFocused && candidates.length > 0 && !activeRoute ? (
              <View
                style={[
                  styles.suggestionsCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  style={styles.suggestionsList}
                >
                  {candidates.slice(0, 12).map((item, idx) => (
                    <Pressable
                      key={item.id}
                      onPress={() => void routeToDestination(item.coords, item.name)}
                      style={({ pressed }) => [
                        styles.suggestionRow,
                        {
                          backgroundColor: pressed ? colors.surfacePressed : 'transparent',
                          borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                          borderTopColor: colors.separator,
                        },
                      ]}
                    >
                      <PinIcon size={16} color={colors.primary} />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[KIP_TYPOGRAPHY.subhead, { color: colors.text }]}
                          numberOfLines={1}
                        >
                          {item.name}
                        </Text>
                        <Text
                          style={[
                            KIP_TYPOGRAPHY.footnote,
                            KIP_TABULAR_NUMS,
                            { color: colors.textSecondary },
                          ]}
                          numberOfLines={1}
                        >
                          {item.distanceMeters != null
                            ? `${formatDistance(item.distanceMeters, units)} · ${item.subtitle}`
                            : item.subtitle}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {/* Clean Status Pill: only shown when routing, in Pin Mode, or Offline */}
            {!inputFocused && hasDownloadedMap && (routingBusy || pinMode || isOffline) ? (
              <View
                style={[
                  styles.tapStatusPill,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.tapStatusDot,
                    {
                      backgroundColor: routingBusy
                        ? colors.accent
                        : pinMode
                          ? colors.primary
                          : colors.textTertiary,
                    },
                  ]}
                />
                <Text
                  style={[
                    KIP_TYPOGRAPHY.footnote,
                    { color: colors.textSecondary },
                  ]}
                  numberOfLines={1}
                >
                  {routingBusy
                    ? 'Calculating route…'
                    : pinMode
                      ? 'Pin mode ON · Tap map to drop stops'
                      : 'Offline · 100% local maps'}
                </Text>
              </View>
            ) : null}

            {(jobError ?? notice) ? (
              <View
                style={[
                  styles.noticeToast,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.accent }]}>
                  {jobError ?? notice}
                </Text>
              </View>
            ) : null}
          </View>
        )}
      </View>

      {/* Right-Side Floating Map Controls (Recenter GPS + Offline Area) */}
      {!downloadMode ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.fabColumn,
            {
              bottom: activeRoute
                ? isNavigating
                  ? 144
                  : routeAlternatives.length > 1
                    ? 282
                    : 244
                : KIP_SPACING.lg,
            },
          ]}
        >
          {!isNavigating ? (
            <TactilePressable
              onPress={() => {
                setPinMode((prev) => !prev);
              }}
              haptic="light"
              accessibilityLabel="Toggle map pin mode"
              contentStyle={[
                styles.mapFab,
                {
                  backgroundColor: pinMode ? colors.primary : colors.surface,
                  borderColor: pinMode ? colors.primary : colors.border,
                },
              ]}
            >
              <PinIcon size={20} color={pinMode ? colors.onPrimary : colors.text} />
            </TactilePressable>
          ) : null}
          {!isNavigating ? (
            <TactilePressable
              onPress={() => {
                setDragCenter(mapCenterRef.current ?? effectiveOrigin);
                setDownloadMode(true);
              }}
              haptic="light"
              accessibilityLabel="Download offline map area"
              contentStyle={[
                styles.mapFab,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <DownloadIcon size={20} color={colors.text} />
            </TactilePressable>
          ) : null}
          <TactilePressable
            onPress={() => setResetHeadingNonce((n) => n + 1)}
            haptic="light"
            accessibilityLabel="Reset map north-up and auto-center"
            contentStyle={[
              styles.mapFab,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.text }]}>N</Text>
          </TactilePressable>
          <TactilePressable
            onPress={() => void acquireCurrentLocation()}
            onLongPress={() => {
              if (!currentLocation) return;
              const gpsStr = `${currentLocation.latitude.toFixed(5)}, ${currentLocation.longitude.toFixed(5)}`;
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              void Share.share({
                message: `My current GPS location: ${gpsStr} (https://maps.google.com/?q=${gpsStr.replace(/\s+/g, '')})`,
              }).catch(() => {});
            }}
            haptic="light"
            accessibilityLabel="Recenter on current GPS location. Long press to share coordinates."
            contentStyle={[
              styles.mapFab,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <GpsIcon size={20} color={locating ? colors.accent : colors.primary} />
            <View
              style={[
                styles.gpsSignalDot,
                {
                  backgroundColor: !currentLocation
                    ? colors.textTertiary
                    : (gpsAccuracyMeters ?? 15) <= 25
                      ? colors.primary
                      : colors.accent,
                },
              ]}
            />
          </TactilePressable>
        </View>
      ) : null}

      {/* Bottom-left Map Scale Bar + 100% Offline Daylight/Sunset Pill */}
      {!downloadMode && !activeRoute && hasDownloadedMap ? (
        <View
          pointerEvents="none"
          style={[styles.scaleBarWrap, { bottom: KIP_SPACING.lg }]}
        >
          <View
            style={[
              styles.scaleBarChip,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={[styles.scaleRule, { borderColor: colors.text }]} />
            <Text
              style={[
                KIP_TYPOGRAPHY.footnote,
                KIP_TABULAR_NUMS,
                { color: colors.textSecondary, fontSize: 11 },
              ]}
            >
              {units === 'imperial' ? '0.5 mi' : '500 m'}
            </Text>
            {daylightInfo ? (
              <Text
                style={[
                  KIP_TYPOGRAPHY.footnote,
                  KIP_TABULAR_NUMS,
                  { color: colors.textSecondary, fontSize: 11 },
                ]}
              >
                · {daylightInfo.label}
              </Text>
            ) : null}
          </View>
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

      {/* Docked Google Maps-Style Bottom Sheet for Route Preview & Active Navigation */}
      {activeRoute && !downloadMode ? (
        <View
          style={[
            styles.bottomSheet,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
            },
          ]}
        >
          {isNavigating ? (
            <View style={styles.navSheetRow}>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    KIP_TYPOGRAPHY.title1,
                    KIP_TABULAR_NUMS,
                    { color: colors.primary },
                  ]}
                >
                  {liveNav?.arrived
                    ? 'Arrived'
                    : `${Math.max(1, Math.round((liveNav?.remainingDurationSeconds ?? activeRoute.durationSeconds) / 60))} min`}
                </Text>
                <Text
                  style={[
                    KIP_TYPOGRAPHY.subhead,
                    KIP_TABULAR_NUMS,
                    { color: colors.textSecondary, marginTop: 2 },
                  ]}
                >
                  {formatDistance(
                    liveNav?.remainingDistanceMeters ?? activeRoute.distanceMeters,
                    units,
                  )}{' '}
                  · {activeRoute.calculatedOffline ? 'Offline route' : 'Road route'}
                </Text>
              </View>

              <Pressable
                onPress={() => router.push('/(tabs)/record')}
                accessibilityRole="button"
                accessibilityLabel={`Trip timer running ${formatDuration(liveTimerMs)}. Open Record`}
                style={[
                  styles.liveTimerPill,
                  { backgroundColor: colors.primaryContainer },
                ]}
              >
                <Text
                  style={[
                    KIP_TYPOGRAPHY.subhead,
                    KIP_TABULAR_NUMS,
                    { color: colors.onPrimaryContainer },
                  ]}
                >
                  {formatDuration(liveTimerMs)}
                </Text>
              </Pressable>

              <TactileButton
                label="End"
                variant="destructive"
                size="md"
                icon={<StopIcon size={13} color="#FFFFFF" />}
                onPress={() => {
                  const destName = activeDestinationName ?? 'Destination';
                  const destCoords = activeDestinationCoords;
                  const plannedDist = activeRoute.distanceMeters;
                  const elapsed = Math.max(liveTimerMs, 1000);
                  const proc = getActiveTrackProcessor();
                  const metrics = proc ? proc.getMetrics(Date.now()) : null;
                  const actualDist =
                    metrics && metrics.distanceMeters > 0
                      ? metrics.distanceMeters
                      : plannedDist;
                  const alreadySaved = savedPlaces.some(
                    (p) =>
                      !p.deletedAt &&
                      p.name.toLowerCase() === destName.toLowerCase(),
                  );
                  if (activeActivity) {
                    const now = Date.now();
                    saveCompletedActivity({
                      ...activeActivity,
                      status: 'completed',
                      endedAt: now,
                      distanceMeters: actualDist,
                      elapsedDurationMs: metrics?.elapsedDurationMs ?? elapsed,
                      movingDurationMs: metrics?.movingDurationMs ?? elapsed,
                      averageSpeedMps: metrics?.averageSpeedMps ?? 0,
                      maxSpeedMps: metrics?.maxSpeedMps ?? 0,
                      endLat: currentLocation?.latitude ?? destCoords?.latitude ?? null,
                      endLng: currentLocation?.longitude ?? destCoords?.longitude ?? null,
                      updatedAt: now,
                    });
                  }
                  void stopBackgroundTrackingSession().catch(() => {});
                  handleClearRoute();
                  setTripSummary({
                    destinationName: destName,
                    destinationCoords: destCoords,
                    distanceMeters: actualDist,
                    durationMs: elapsed,
                    saved: alreadySaved,
                  });
                }}
              />
            </View>
          ) : (
            <View style={styles.previewSheet}>
              <View style={styles.previewHeader}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {activeDestinationName ?? 'Destination'}
                  </Text>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.subhead,
                      KIP_TABULAR_NUMS,
                      { color: colors.textSecondary, marginTop: 2 },
                    ]}
                  >
                    {Math.max(1, Math.round(activeRoute.durationSeconds / 60))} min ·{' '}
                    {formatDistance(activeRoute.distanceMeters, units)} ·{' '}
                    {activeRoute.calculatedOffline ? 'Offline estimate' : 'Road route'}
                  </Text>
                </View>
                <TactilePressable
                  onPress={handleClearRoute}
                  accessibilityLabel="Close route preview"
                  contentStyle={styles.iconHit}
                >
                  <CloseIcon size={20} color={colors.textSecondary} />
                </TactilePressable>
              </View>

              {/* Interactive Stops Bar (Route directly, Rename, Remove, or Toggle Include Stops) */}
              {waypoints.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.stopsChipsRow}
                >
                  <Pressable
                    onPress={() => {
                      const next = !includeStops;
                      setIncludeStops(next);
                      if (activeDestinationCoords) {
                        void routeToDestination(
                          activeDestinationCoords,
                          activeDestinationName ?? 'Destination',
                          { stopsOverride: next ? waypoints : [] },
                        );
                      }
                    }}
                    style={[
                      styles.stopChip,
                      {
                        backgroundColor: includeStops
                          ? colors.primaryContainer
                          : colors.background,
                        borderColor: includeStops ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        KIP_TYPOGRAPHY.footnote,
                        {
                          color: includeStops
                            ? colors.onPrimaryContainer
                            : colors.textSecondary,
                          fontWeight: '700',
                        },
                      ]}
                    >
                      {includeStops ? 'Stops: ON' : 'Stops: OFF'}
                    </Text>
                  </Pressable>
                  {waypoints.map((stop, idx) => (
                    <Pressable
                      key={stop.id}
                      onPress={() => {
                        Alert.alert(stop.name, 'Choose an action for this stop.', [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Route Directly Here',
                            onPress: () =>
                              void routeToDestination(stop.coords, stop.name, {
                                stopsOverride: [],
                              }),
                          },
                          {
                            text: 'Rename',
                            onPress: () => {
                              setRenameStopText(stop.name);
                              setRenameStopTarget({ id: stop.id, name: stop.name });
                            },
                          },
                          {
                            text: 'Remove',
                            style: 'destructive',
                            onPress: () => {
                              const nextStops = waypoints.filter((w) => w.id !== stop.id);
                              setWaypoints(nextStops);
                              if (activeDestinationCoords && includeStops) {
                                void routeToDestination(
                                  activeDestinationCoords,
                                  activeDestinationName ?? 'Destination',
                                  { stopsOverride: nextStops },
                                );
                              }
                            },
                          },
                        ]);
                      }}
                      style={[
                        styles.stopChip,
                        {
                          backgroundColor: colors.background,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[KIP_TYPOGRAPHY.footnote, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {idx + 1}. {stop.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}

              {/* Route alternatives selector when multiple routes exist */}
              {routeAlternatives.length > 1 ? (
                <View style={styles.modeSwitchRow}>
                  {routeAlternatives.map((alt, idx) => {
                    const selected = activeRoute?.id === alt.id;
                    const mins = Math.max(1, Math.round(alt.durationSeconds / 60));
                    return (
                      <Pressable
                        key={alt.id}
                        onPress={() =>
                          setActiveRoute(
                            alt,
                            activeDestinationName,
                            activeDestinationCoords,
                          )
                        }
                        style={[
                          styles.modeSwitchPill,
                          {
                            backgroundColor: selected
                              ? colors.primaryContainer
                              : colors.background,
                            borderColor: selected ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            KIP_TYPOGRAPHY.footnote,
                            KIP_TABULAR_NUMS,
                            {
                              color: selected
                                ? colors.onPrimaryContainer
                                : colors.textSecondary,
                              fontWeight: selected ? '700' : '500',
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {idx === 0 ? 'Shortest' : `Alt ${idx + 1}`} · {mins}m
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {/* Travel mode switcher (Walk / Bike / Drive) */}
              <View style={styles.modeSwitchRow}>
                {(
                  [
                    { id: 'walking', label: 'Walk' },
                    { id: 'cycling', label: 'Bike' },
                    { id: 'driving', label: 'Drive' },
                  ] as const
                ).map((mode) => {
                  const active = routingProfile === mode.id;
                  const iconColor = active ? colors.onPrimary : colors.textSecondary;
                  return (
                    <Pressable
                      key={mode.id}
                      onPress={() => {
                        if (active) return;
                        updateSettings({ defaultRoutingProfile: mode.id });
                        if (activeDestinationCoords) {
                          void routeToDestination(
                            activeDestinationCoords,
                            activeDestinationName ?? 'Destination',
                            { profileOverride: mode.id },
                          );
                        }
                      }}
                      style={[
                        styles.modeSwitchPill,
                        {
                          backgroundColor: active
                            ? colors.primary
                            : colors.background,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      {mode.id === 'walking' ? (
                        <WalkIcon size={14} color={iconColor} />
                      ) : mode.id === 'cycling' ? (
                        <BikeIcon size={14} color={iconColor} />
                      ) : (
                        <CarIcon size={14} color={iconColor} />
                      )}
                      <Text
                        style={[
                          KIP_TYPOGRAPHY.caption,
                          {
                            color: iconColor,
                          },
                        ]}
                      >
                        {mode.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.previewActionsRow}>
                <TactileButton
                  label={routingBusy ? 'Routing...' : 'Start'}
                  variant="primary"
                  size="md"
                  loading={routingBusy}
                  icon={<PlayIcon size={15} color={colors.onPrimary} />}
                  onPress={() => void handleStartNavigation()}
                  style={{ flex: 1 }}
                />
                {activeDestinationCoords ? (
                  <TactileButton
                    label={waypoints.length > 0 ? `+Pin (${waypoints.length})` : '+Pin'}
                    variant="secondary"
                    size="md"
                    onPress={() => {
                      const stopNum = waypoints.length + 1;
                      const nextStops = [
                        ...waypoints,
                        {
                          id: `stop_${Date.now()}`,
                          name: activeDestinationName || `Stop ${stopNum}`,
                          coords: activeDestinationCoords,
                        },
                      ];
                      setWaypoints(nextStops);
                      setNotice(`Added "${activeDestinationName || `Stop ${stopNum}`}" to stops.`);
                    }}
                  />
                ) : null}
                {activeDestinationCoords ? (
                  <TactileButton
                    label="Save"
                    variant="secondary"
                    size="md"
                    icon={<PinIcon size={15} color={colors.primary} />}
                    onPress={() =>
                      openSavePlaceModal(
                        activeDestinationName ?? 'Saved Pin',
                        activeDestinationCoords,
                      )
                    }
                  />
                ) : null}
              </View>
            </View>
          )}
        </View>
      ) : null}
      {/* Rename Stop Modal */}
      <Modal
        visible={Boolean(renameStopTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setRenameStopTarget(null)}
      >
        <View style={styles.wrapBackdrop}>
          <View
            style={[
              styles.wrapCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}>
              Rename Stop
            </Text>
            <TextInput
              value={renameStopText}
              onChangeText={setRenameStopText}
              placeholder="e.g. Coffee Shop, Gas Station"
              placeholderTextColor={colors.textTertiary}
              autoFocus
              style={[
                KIP_TYPOGRAPHY.body,
                styles.saveModalInput,
                {
                  color: colors.text,
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                },
              ]}
            />
            <View style={styles.previewActionsRow}>
              <TactileButton
                label="Cancel"
                variant="secondary"
                size="md"
                onPress={() => setRenameStopTarget(null)}
                style={{ flex: 1 }}
              />
              <TactileButton
                label="Save"
                variant="primary"
                size="md"
                onPress={() => {
                  if (renameStopTarget && renameStopText.trim()) {
                    setWaypoints((prev) =>
                      prev.map((w) =>
                        w.id === renameStopTarget.id
                          ? { ...w, name: renameStopText.trim() }
                          : w,
                      ),
                    );
                  }
                  setRenameStopTarget(null);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Custom Pin Naming Modal */}
      <Modal
        visible={Boolean(saveModalTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setSaveModalTarget(null)}
      >
        <View style={styles.wrapBackdrop}>
          <View
            style={[
              styles.wrapCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.primary }]}>
              SAVE PLACE
            </Text>
            <Text
              style={[KIP_TYPOGRAPHY.title2, { color: colors.text, marginTop: 4 }]}
            >
              Name this location
            </Text>
            <TextInput
              value={savePlaceName}
              onChangeText={setSavePlaceName}
              placeholder="e.g. Home, Work, Gym, Parked Car"
              placeholderTextColor={colors.textTertiary}
              returnKeyType="done"
              onSubmitEditing={confirmSavePlace}
              style={[
                KIP_TYPOGRAPHY.body,
                styles.inlineSearchRow,
                {
                  color: colors.text,
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  marginTop: KIP_SPACING.md,
                },
              ]}
            />
            <View style={[styles.wrapActionsRow, { marginTop: KIP_SPACING.sm }]}>
              {(['home', 'work', 'custom'] as const).map((lbl) => (
                <Pressable
                  key={lbl}
                  onPress={() => {
                    setSavePlaceLabel(lbl);
                    if (!savePlaceName.trim() && lbl !== 'custom') {
                      setSavePlaceName(lbl === 'home' ? 'Home' : 'Work');
                    }
                  }}
                  style={[
                    styles.savedChip,
                    {
                      backgroundColor:
                        savePlaceLabel === lbl ? colors.primary : colors.background,
                      borderColor:
                        savePlaceLabel === lbl ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.footnote,
                      {
                        color:
                          savePlaceLabel === lbl ? colors.onPrimary : colors.text,
                      },
                    ]}
                  >
                    {lbl === 'home' ? 'Home' : lbl === 'work' ? 'Work' : 'Favorite'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={[styles.wrapActionsRow, { marginTop: KIP_SPACING.lg }]}>
              <TactileButton
                label="Cancel"
                variant="secondary"
                size="md"
                onPress={() => setSaveModalTarget(null)}
                style={{ flex: 1 }}
              />
              <TactileButton
                label="Save"
                variant="primary"
                size="md"
                onPress={confirmSavePlace}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Strava-Style Trip Wrap-Up Modal */}
      <Modal
        visible={Boolean(tripSummary)}
        transparent
        animationType="fade"
        onRequestClose={() => setTripSummary(null)}
      >
        <View style={styles.wrapBackdrop}>
          <View
            style={[
              styles.wrapCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.primary }]}>
              TRIP COMPLETE
            </Text>
            <Text
              style={[KIP_TYPOGRAPHY.title1, { color: colors.text, marginTop: 4 }]}
              numberOfLines={2}
            >
              {tripSummary?.destinationName}
            </Text>

            <View
              style={[
                styles.wrapStatsRow,
                { borderTopColor: colors.separator, borderBottomColor: colors.separator },
              ]}
            >
              <View style={styles.wrapStatCol}>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  DISTANCE
                </Text>
                <Text style={[KIP_TYPOGRAPHY.title2, KIP_TABULAR_NUMS, { color: colors.text }]}>
                  {formatDistance(tripSummary?.distanceMeters ?? 0, units)}
                </Text>
              </View>
              <View style={styles.wrapStatCol}>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  TIME
                </Text>
                <Text style={[KIP_TYPOGRAPHY.title2, KIP_TABULAR_NUMS, { color: colors.text }]}>
                  {formatDuration(tripSummary?.durationMs ?? 0)}
                </Text>
              </View>
            </View>

            <View style={styles.wrapActionsRow}>
              {tripSummary && !tripSummary.saved && tripSummary.destinationCoords ? (
                <TactileButton
                  label="Save Place"
                  variant="secondary"
                  size="md"
                  icon={<PinIcon size={15} color={colors.primary} />}
                  onPress={() => {
                    if (tripSummary.destinationCoords) {
                      openSavePlaceModal(
                        tripSummary.destinationName,
                        tripSummary.destinationCoords,
                      );
                      setTripSummary((prev) => (prev ? { ...prev, saved: true } : null));
                    }
                  }}
                  style={{ flex: 1 }}
                />
              ) : null}
              <TactileButton
                label="Done"
                variant="primary"
                size="md"
                onPress={() => setTripSummary(null)}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
  },
  gateContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: KIP_SPACING.xl,
  },
  gateCard: {
    borderRadius: KIP_RADII.lg,
    borderWidth: KIP_BORDER_WIDTH,
    padding: KIP_SPACING.xl,
  },
  gateBar: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  gateBarFill: {
    height: 8,
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: KIP_SPACING.lg,
    zIndex: 20,
  },
  searchPill: {
    minHeight: 52,
    borderRadius: KIP_RADII.pill,
    borderWidth: KIP_BORDER_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: KIP_SPACING.md,
    gap: KIP_SPACING.sm,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
  navFavicon: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  destInput: {
    flex: 1,
    paddingVertical: KIP_SPACING.sm,
  },
  iconHit: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionsCard: {
    marginTop: KIP_SPACING.sm,
    borderRadius: KIP_RADII.md,
    borderWidth: KIP_BORDER_WIDTH,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 6,
  },
  suggestionsList: {
    maxHeight: 220,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
    paddingHorizontal: KIP_SPACING.lg,
    paddingVertical: KIP_SPACING.md,
  },
  noticeToast: {
    marginTop: KIP_SPACING.sm,
    borderRadius: KIP_RADII.sm,
    borderWidth: KIP_BORDER_WIDTH,
    paddingHorizontal: KIP_SPACING.md,
    paddingVertical: KIP_SPACING.sm,
  },
  floatingCard: {
    borderRadius: KIP_RADII.lg,
    borderWidth: KIP_BORDER_WIDTH,
    padding: KIP_SPACING.lg,
    gap: KIP_SPACING.md,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 6,
  },
  inlineSearchRow: {
    minHeight: 44,
    borderRadius: KIP_RADII.sm,
    borderWidth: KIP_BORDER_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: KIP_SPACING.md,
    gap: KIP_SPACING.sm,
  },
  dragHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  radiusInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
  },
  turnBanner: {
    borderRadius: KIP_RADII.md,
    paddingHorizontal: KIP_SPACING.lg,
    paddingVertical: KIP_SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 8,
  },
  turnIconBadge: {
    width: 40,
    height: 40,
    borderRadius: KIP_RADII.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceTogglePill: {
    paddingHorizontal: KIP_SPACING.sm,
    paddingVertical: 6,
    borderRadius: KIP_RADII.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  reticleCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabColumn: {
    position: 'absolute',
    right: KIP_SPACING.lg,
    gap: KIP_SPACING.md,
    zIndex: 15,
  },
  mapFab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: KIP_BORDER_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 5,
  },
  bottomSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: KIP_RADII.xl,
    borderTopRightRadius: KIP_RADII.xl,
    borderTopWidth: KIP_BORDER_WIDTH,
    paddingHorizontal: KIP_SPACING.lg,
    paddingTop: KIP_SPACING.sm,
    paddingBottom: KIP_SPACING.lg,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 10,
    zIndex: 25,
  },
  sheetGrabber: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: KIP_SPACING.md,
  },
  previewSheet: {
    gap: KIP_SPACING.md,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
  },
  navSheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
  },
  liveTimerPill: {
    paddingHorizontal: KIP_SPACING.md,
    paddingVertical: KIP_SPACING.sm,
    borderRadius: KIP_RADII.pill,
  },
  savedChipsRow: {
    gap: KIP_SPACING.sm,
    paddingTop: KIP_SPACING.sm,
    paddingBottom: 2,
  },
  tapStatusPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: KIP_SPACING.xs,
    paddingHorizontal: KIP_SPACING.md,
    paddingVertical: 5,
    borderRadius: KIP_RADII.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tapStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  gpsSignalDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  scaleBarWrap: {
    position: 'absolute',
    left: KIP_SPACING.lg,
  },
  scaleBarChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
  },
  scaleRule: {
    width: 28,
    height: 5,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
  },
  savedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: KIP_SPACING.md,
    paddingVertical: 7,
    borderRadius: KIP_RADII.pill,
    borderWidth: KIP_BORDER_WIDTH,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  previewActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.sm,
  },
  modeSwitchRow: {
    flexDirection: 'row',
    gap: KIP_SPACING.xs,
    marginBottom: KIP_SPACING.xs,
  },
  modeSwitchPill: {
    flex: 1,
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
  },
  searchRouteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: KIP_RADII.pill,
  },
  stopsChipsRow: {
    gap: KIP_SPACING.xs,
    paddingBottom: KIP_SPACING.xs,
  },
  stopChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
  },
  saveModalInput: {
    borderWidth: 1,
    borderRadius: KIP_RADII.md,
    paddingHorizontal: KIP_SPACING.md,
    paddingVertical: 10,
    marginVertical: KIP_SPACING.md,
  },
  wrapBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(12, 18, 16, 0.55)',
    justifyContent: 'center',
    paddingHorizontal: KIP_SPACING.xl,
  },
  wrapCard: {
    borderRadius: KIP_RADII.xl,
    borderWidth: KIP_BORDER_WIDTH,
    padding: KIP_SPACING.xl,
  },
  wrapStatsRow: {
    flexDirection: 'row',
    marginTop: KIP_SPACING.lg,
    marginBottom: KIP_SPACING.lg,
    paddingVertical: KIP_SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: KIP_SPACING.lg,
  },
  wrapStatCol: {
    flex: 1,
    gap: 4,
  },
  wrapActionsRow: {
    flexDirection: 'row',
    gap: KIP_SPACING.sm,
  },
});
