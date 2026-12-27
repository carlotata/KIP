import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Image,
  Keyboard,
  Linking,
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
  KIP_TAB_BAR_CLEARANCE,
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
  PlusIcon,
  StopIcon,
} from '../../src/components/KipIcons';
import { TactileButton, TactilePressable } from '../../src/components/KipUI';
import { KipMapCanvas } from '../../src/components/KipMapCanvas';
import { OfflineNavigationService } from '../../src/features/navigation/navigationService';
import { fetchRoadRoutes } from '../../src/features/navigation/roadRouter';
import { computeLiveNavProgress, haversineMeters } from '../../src/features/navigation/liveNavProgress';
import { getOfflineDaylightInfo } from '../../src/features/navigation/sunTimes';
import {
  buildGoogleMapsUrl,
  extractGoogleMapsCoordsFromHtml,
  matchesOfflinePlaceQuery,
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
import { ensureForegroundLocationPermission } from '../../src/features/tracking/locationPermissions';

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

function parseGoogleMapsUrl(raw: string): { coords: Coordinates; name: string | null } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const validate = (latStr: string, lngStr: string): Coordinates | null => {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return null;
    }
    return { latitude: Number(lat.toFixed(5)), longitude: Number(lng.toFixed(5)) };
  };

  // Extract optional place name from /maps/place/<Name>/
  let extractedName: string | null = null;
  const placeMatch = trimmed.match(/\/maps\/place\/([^/@?]+)/i);
  if (placeMatch?.[1]) {
    try {
      extractedName = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim() || null;
    } catch {
      extractedName = placeMatch[1].replace(/\+/g, ' ').trim() || null;
    }
  }

  // 1. !3d<lat>!4d<lng> (exact pin coords in Google Maps URLs)
  const pinMatch = trimmed.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (pinMatch?.[1] && pinMatch[2]) {
    const coords = validate(pinMatch[1], pinMatch[2]);
    if (coords) return { coords, name: extractedName };
  }

  // 2. @lat,lng
  const atMatch = trimmed.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch?.[1] && atMatch[2]) {
    const coords = validate(atMatch[1], atMatch[2]);
    if (coords) return { coords, name: extractedName };
  }

  // 3. ?q=lat,lng or &ll=lat,lng or &query=lat,lng or geo:lat,lng
  const qMatch = trimmed.match(/(?:[?&](?:q|ll|query)=|geo:)(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i);
  if (qMatch?.[1] && qMatch[2]) {
    const coords = validate(qMatch[1], qMatch[2]);
    if (coords) return { coords, name: extractedName };
  }

  return null;
}

function isShortGoogleMapsUrl(raw: string): boolean {
  return /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(raw.trim());
}

function splitPlaceLabel(raw: string): { title: string; subtitle: string | null } {
  const trimmed = raw.trim();
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx <= 0) {
    return { title: trimmed || 'Destination', subtitle: null };
  }
  const title = trimmed.slice(0, commaIdx).trim();
  const subtitle = trimmed.slice(commaIdx + 1).trim();
  return {
    title: title || trimmed,
    subtitle: subtitle || null,
  };
}

export default function MapScreen() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const tabBarClearance = KIP_TAB_BAR_CLEARANCE + Math.max(insets.bottom, 10);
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
  const [fitRadiusNonce, setFitRadiusNonce] = useState(0);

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
  const [pinpointMode, setPinpointMode] = useState(false);
  const [pinpointCoords, setPinpointCoords] = useState<Coordinates | null>(null);
  const [pinpointLinkInput, setPinpointLinkInput] = useState('');
  const [pinpointPresetName, setPinpointPresetName] = useState('');
  const [pinpointLinkBusy, setPinpointLinkBusy] = useState(false);
  const [expandRouteTitle, setExpandRouteTitle] = useState(false);
  const [managePlaceTarget, setManagePlaceTarget] = useState<{
    id: string;
    name: string;
    coords: Coordinates;
  } | null>(null);
  const [searchMenuOpen, setSearchMenuOpen] = useState(false);
  const [savedListModalOpen, setSavedListModalOpen] = useState(false);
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
      // Only asks the OS once; if location is already on, it just reads it.
      const granted = await ensureForegroundLocationPermission();
      if (!granted) return;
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
    void ensureForegroundLocationPermission()
      .then((granted) => {
        if (cancelled || !granted) return null;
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

  // Intercept Android hardware back to dismiss one overlay at a time
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (inputFocused) {
        setInputFocused(false);
        Keyboard.dismiss();
        return true;
      }
      if (downloadMode) {
        setDownloadMode(false);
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
      setRoutingBusy(true);
      try {
        // 1. Direct Point A -> Point B road routing (OSRM) with alternatives, sorted shortest-first
        let routes = await fetchRoadRoutes({
          origin: effectiveOrigin,
          destination: destCoords,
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
        setDestinationQuery(splitPlaceLabel(destName).title);
        setExpandRouteTitle(false);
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
      : list.filter((item) => matchesOfflinePlaceQuery(item.name, item.subtitle, q))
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
    const trimmed = defaultName.trim();
    const isGeneric =
      !trimmed ||
      trimmed === 'Saved Place' ||
      trimmed === 'Saved Pin' ||
      trimmed.startsWith('Pin (');
    setSavePlaceName(isGeneric ? '' : trimmed);
    setSaveModalTarget({ defaultName: isGeneric ? '' : trimmed, coords });
  }, []);

  const confirmSavePlace = useCallback(() => {
    if (!saveModalTarget) return;
    const finalName = savePlaceName.trim();
    if (!finalName) {
      setNotice('Type a name for this location.');
      return;
    }
    const lower = finalName.toLowerCase();
    const inferredLabel: 'home' | 'work' | 'custom' =
      lower === 'home' ? 'home' : lower === 'work' ? 'work' : 'custom';

    const existing = savedPlaces.find(
      (p) => !p.deletedAt && p.name.toLowerCase() === lower,
    );
    if (existing) {
      removeSavedPlace(existing.id);
    }

    const now = Date.now();
    addSavedPlace({
      id: `place_${now}`,
      userId,
      name: finalName,
      label: inferredLabel,
      latitude: saveModalTarget.coords.latitude,
      longitude: saveModalTarget.coords.longitude,
      address: null,
      notes: 'Saved from Map',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setNotice(existing ? `Updated "${finalName}" location.` : `Saved "${finalName}".`);
    setSaveModalTarget(null);
  }, [addSavedPlace, removeSavedPlace, saveModalTarget, savePlaceName, savedPlaces, userId]);

  const handleSubmitDestinationText = async () => {
    if (!hasDownloadedMap) {
      setNotice('Download your local map first before choosing a destination.');
      return;
    }
    const raw = destinationQuery.trim();
    const parsedCoords = parseCoordinateQuery(raw);
    if (parsedCoords) {
      void routeToDestination(
        parsedCoords,
        `${parsedCoords.latitude.toFixed(4)}, ${parsedCoords.longitude.toFixed(4)}`,
      );
      return;
    }

    // Direct Google Maps link (works 100% offline for full URLs)
    const directMapLink = parseGoogleMapsUrl(raw);
    if (directMapLink) {
      const label =
        directMapLink.name ??
        `Pin (${directMapLink.coords.latitude.toFixed(4)}, ${directMapLink.coords.longitude.toFixed(4)})`;
      void routeToDestination(directMapLink.coords, label);
      return;
    }

    // Short maps.app.goo.gl link (resolves redirect + HTML fallback when online)
    if (isShortGoogleMapsUrl(raw)) {
      setRoutingBusy(true);
      try {
        const resolved = await resolveMapsLinkOrCoords(raw);
        if (resolved) {
          const label =
            resolved.name ??
            `Pin (${resolved.coords.latitude.toFixed(4)}, ${resolved.coords.longitude.toFixed(4)})`;
          await routeToDestination(resolved.coords, label);
          return;
        }
      } finally {
        setRoutingBusy(false);
      }
      return;
    }

    if (candidates[0]) {
      void routeToDestination(candidates[0].coords, candidates[0].name);
      return;
    }
    setNotice('Tap directly on the map inside your downloaded area to set your destination.');
  };

  const resolveMapsLinkOrCoords = useCallback(
    async (
      rawInput: string,
    ): Promise<{ coords: Coordinates; name: string | null } | null> => {
      const raw = rawInput.trim();
      if (!raw) return null;

      const parsedCoords = parseCoordinateQuery(raw);
      if (parsedCoords) {
        return { coords: parsedCoords, name: null };
      }

      const directMapLink = parseGoogleMapsUrl(raw);
      if (directMapLink) {
        return directMapLink;
      }

      if (isShortGoogleMapsUrl(raw)) {
        try {
          const res = await fetch(raw, { redirect: 'follow' });
          const resolved = parseGoogleMapsUrl(res.url);
          if (resolved) return resolved;

          const html = await res.text();
          const fromHtml = extractGoogleMapsCoordsFromHtml(html, res.url);
          if (fromHtml) return fromHtml;

          const placeMatch = res.url.match(/\/maps\/place\/([^/@?]+)/i);
          if (placeMatch?.[1]) {
            const placeQuery = decodeURIComponent(placeMatch[1].replace(/\+/g, ' '))
              .replace(/^[A-Z0-9]{4,8}\+[A-Z0-9]{2,3}\s+/i, '')
              .trim();
            if (placeQuery) {
              const hits = await searchPlacesOnline({ query: placeQuery, limit: 1 });
              if (hits[0]) {
                return { coords: hits[0].coords, name: hits[0].name };
              }
            }
          }

          setNotice('Could not extract coordinates from that Google Maps link.');
          return null;
        } catch {
          setNotice('Connect to internet to expand short maps.app.goo.gl links.');
          return null;
        }
      }

      return null;
    },
    [],
  );

  const handleApplyPinpointLink = useCallback(
    async (overrideRaw?: string) => {
      const raw = (overrideRaw ?? pinpointLinkInput).trim();
      if (!raw) return;
      setPinpointLinkBusy(true);
      try {
        const resolved = await resolveMapsLinkOrCoords(raw);
        if (!resolved) {
          if (!isShortGoogleMapsUrl(raw)) {
            setNotice('Paste a valid Google Maps link or lat, lng coordinates.');
          }
          return;
        }
        setPinpointCoords(resolved.coords);
        setRecenterNonce((n) => n + 1);
        if (resolved.name && !pinpointPresetName) {
          setPinpointPresetName(resolved.name);
        }
        setPinpointLinkInput('');
        Keyboard.dismiss();
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setNotice(
          resolved.name
            ? `Located "${splitPlaceLabel(resolved.name).title}".`
            : 'Located pinpoint from link.',
        );
      } finally {
        setPinpointLinkBusy(false);
      }
    },
    [pinpointLinkInput, pinpointPresetName, resolveMapsLinkOrCoords],
  );

  const searchLinkPreview = useMemo(() => {
    const raw = destinationQuery.trim();
    if (!raw) return null;
    const direct = parseGoogleMapsUrl(raw);
    if (direct) {
      return {
        kind: 'direct' as const,
        name: direct.name ?? 'Google Maps Pin',
        coords: direct.coords,
      };
    }
    const coords = parseCoordinateQuery(raw);
    if (coords) {
      return {
        kind: 'coords' as const,
        name: 'Pinned Coordinates',
        coords,
      };
    }
    if (isShortGoogleMapsUrl(raw)) {
      return {
        kind: 'short' as const,
        name: 'Short Google Maps Link',
        coords: null,
      };
    }
    return null;
  }, [destinationQuery]);

  const handleSearchLinkAsPinpoint = useCallback(async () => {
    const raw = destinationQuery.trim();
    if (!raw) return;
    setRoutingBusy(true);
    try {
      const resolved = await resolveMapsLinkOrCoords(raw);
      if (!resolved) return;
      setInputFocused(false);
      setDestinationQuery('');
      Keyboard.dismiss();
      setPinpointCoords(resolved.coords);
      setPinpointPresetName(resolved.name ?? '');
      setPinpointLinkInput('');
      setPinpointMode(true);
      setRecenterNonce((n) => n + 1);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setNotice(
        resolved.name
          ? `Located "${splitPlaceLabel(resolved.name).title}". Tap Save to keep it.`
          : 'Located pinpoint. Tap Save to keep it.',
      );
    } finally {
      setRoutingBusy(false);
    }
  }, [destinationQuery, resolveMapsLinkOrCoords]);

  const handleMapTap = (coords: Coordinates) => {
    if (searchMenuOpen) {
      setSearchMenuOpen(false);
      return;
    }
    // Tapping the map while search is open dismisses search cleanly
    if (inputFocused) {
      setInputFocused(false);
      Keyboard.dismiss();
      return;
    }
    // Only + Pinpoint Mode allows placing a pinpoint by tapping the map
    if (pinpointMode && !downloadMode && !isNavigating) {
      setPinpointCoords(coords);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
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
        savedPlaces={savedPlaces}
        activeRoute={activeRoute}
        previewBbox={previewBbox}
        fitBboxKey={downloadMode ? `${radiusKm}:${fitRadiusNonce}` : null}
        cameraCenter={
          downloadMode
            ? activeDragTarget
            : pinpointMode && pinpointCoords
              ? pinpointCoords
              : effectiveOrigin
        }
        recenterNonce={recenterNonce}
        resetHeadingNonce={resetHeadingNonce}
        offlineStyle={offlineStyle}
        navigationMode={isNavigating}
        onCenterChange={(c) => {
          mapCenterRef.current = c;
          if (downloadMode) setDragCenter(c);
          if (pinpointMode) setPinpointCoords(c);
        }}
        onMapTap={handleMapTap}
        onSavedPlacePress={(place) =>
          void routeToDestination(
            { latitude: place.latitude, longitude: place.longitude },
            place.name,
          )
        }
      />

      {downloadMode ? (
        <View pointerEvents="none" style={styles.reticleCenter}>
          <FrameAreaIcon size={28} color={colors.primary} strokeWidth={2.2} />
        </View>
      ) : pinpointMode ? (
        <View pointerEvents="none" style={styles.reticleCenter}>
          <PinIcon size={32} color={colors.primary} />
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
                label="Fit"
                variant="secondary"
                size="sm"
                accessibilityLabel="Zoom out to show the whole radius"
                onPress={() => setFitRadiusNonce((n) => n + 1)}
              />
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
        ) : pinpointMode ? (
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
              <View style={{ flex: 1 }}>
                <Text style={[KIP_TYPOGRAPHY.headline, { color: colors.text }]}>
                  Pinpoint Location
                </Text>
                <Text
                  style={[
                    KIP_TYPOGRAPHY.caption,
                    KIP_TABULAR_NUMS,
                    { color: colors.textSecondary, marginTop: 2 },
                  ]}
                  numberOfLines={1}
                >
                  {pinpointCoords
                    ? `Pan map or paste link · ${pinpointCoords.latitude.toFixed(5)}, ${pinpointCoords.longitude.toFixed(5)}`
                    : 'Pan map or paste a Google Maps link'}
                </Text>
              </View>
              <TactilePressable
                onPress={() => {
                  setPinpointMode(false);
                  setPinpointLinkInput('');
                  setPinpointPresetName('');
                }}
                accessibilityLabel="Exit Pinpoint Mode"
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
                value={pinpointLinkInput}
                onChangeText={(text) => {
                  setPinpointLinkInput(text);
                  const trimmed = text.trim();
                  if (
                    !pinpointLinkBusy &&
                    (isShortGoogleMapsUrl(trimmed) || Boolean(parseGoogleMapsUrl(trimmed)))
                  ) {
                    void handleApplyPinpointLink(trimmed);
                  }
                }}
                onSubmitEditing={() => void handleApplyPinpointLink()}
                returnKeyType="go"
                placeholder="Paste Google Maps link or lat, lng"
                placeholderTextColor={colors.textTertiary}
                style={[KIP_TYPOGRAPHY.body, { flex: 1, color: colors.text }]}
              />
              {pinpointLinkInput.trim().length > 0 ? (
                <TactileButton
                  label={pinpointLinkBusy ? '...' : 'Apply'}
                  variant="secondary"
                  size="sm"
                  loading={pinpointLinkBusy}
                  onPress={() => void handleApplyPinpointLink()}
                />
              ) : null}
            </View>
            <View style={[styles.previewActionsRow, { marginTop: KIP_SPACING.xs }]}>
              <TactileButton
                label="My GPS"
                variant="secondary"
                size="sm"
                onPress={() => {
                  if (!effectiveOrigin) {
                    setNotice('Waiting for GPS lock.');
                    return;
                  }
                  setPinpointCoords(effectiveOrigin);
                  setRecenterNonce((n) => n + 1);
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }}
              />
              <TactileButton
                label="Route"
                variant="secondary"
                size="sm"
                onPress={() => {
                  const target = pinpointCoords ?? mapCenterRef.current ?? effectiveOrigin;
                  if (!target) return;
                  const label =
                    pinpointPresetName ||
                    `Pin (${target.latitude.toFixed(4)}, ${target.longitude.toFixed(4)})`;
                  setPinpointMode(false);
                  setPinpointLinkInput('');
                  setPinpointPresetName('');
                  void routeToDestination(target, label);
                }}
                style={{ flex: 1 }}
              />
              <TactileButton
                label="Save"
                variant="primary"
                size="sm"
                icon={<PinIcon size={14} color={colors.onPrimary} />}
                onPress={() => {
                  const target = pinpointCoords ?? mapCenterRef.current ?? effectiveOrigin;
                  if (!target) return;
                  const preset = pinpointPresetName;
                  setPinpointMode(false);
                  setPinpointLinkInput('');
                  setPinpointPresetName('');
                  openSavePlaceModal(preset, target);
                }}
                style={{ flex: 1 }}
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
                placeholder="Search place or paste Maps link"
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
              <TactilePressable
                onPress={() => {
                  setInputFocused(false);
                  Keyboard.dismiss();
                  setSearchMenuOpen((v) => !v);
                }}
                accessibilityLabel="More map options"
                contentStyle={styles.iconHit}
              >
                <Text
                  style={{
                    fontSize: 20,
                    lineHeight: 22,
                    fontWeight: '700',
                    color: colors.textSecondary,
                  }}
                >
                  ⋮
                </Text>
              </TactilePressable>
            </View>

            {/* 3-Dot Vertical Options Dropdown (true overlay, does not shift layout) */}
            {searchMenuOpen ? (
              <View
                style={[
                  styles.suggestionsCard,
                  styles.searchMenuOverlay,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Pressable
                  onPress={() => {
                    setSearchMenuOpen(false);
                    const startCoords =
                      activeDestinationCoords ?? mapCenterRef.current ?? effectiveOrigin;
                    if (!startCoords) {
                      setNotice('Waiting for GPS lock before opening Pinpoint Mode.');
                      return;
                    }
                    setPinpointCoords(startCoords);
                    setPinpointPresetName(activeDestinationName ?? '');
                    setPinpointLinkInput('');
                    setPinpointMode(true);
                  }}
                  style={({ pressed }) => [
                    styles.suggestionRow,
                    { backgroundColor: pressed ? colors.surfacePressed : 'transparent' },
                  ]}
                >
                  <PlusIcon size={16} color={colors.primary} />
                  <Text style={[KIP_TYPOGRAPHY.subhead, { color: colors.text }]}>
                    Add Pinpoint
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setSearchMenuOpen(false);
                    setSavedListModalOpen(true);
                  }}
                  style={({ pressed }) => [
                    styles.suggestionRow,
                    {
                      backgroundColor: pressed ? colors.surfacePressed : 'transparent',
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.separator,
                    },
                  ]}
                >
                  <PinIcon size={16} color={colors.primary} />
                  <Text style={[KIP_TYPOGRAPHY.subhead, { color: colors.text }]}>
                    Saved Pinpoints
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setSearchMenuOpen(false);
                    setDragCenter(mapCenterRef.current ?? effectiveOrigin);
                    setDownloadMode(true);
                  }}
                  style={({ pressed }) => [
                    styles.suggestionRow,
                    {
                      backgroundColor: pressed ? colors.surfacePressed : 'transparent',
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.separator,
                    },
                  ]}
                >
                  <DownloadIcon size={16} color={colors.primary} />
                  <Text style={[KIP_TYPOGRAPHY.subhead, { color: colors.text }]}>
                    Download Area
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {/* Quick Saved Places Chips (only shown when user has saved places) */}
            {!activeRoute && !inputFocused && savedPlaces.some((p) => !p.deletedAt) ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.savedChipsRow}
              >
                {[...savedPlaces]
                  .filter((p) => !p.deletedAt)
                  .sort((a, b) => {
                    const rank = (lbl: string) =>
                      lbl === 'home' ? 0 : lbl === 'work' ? 1 : 2;
                    return rank(a.label) - rank(b.label);
                  })
                  .slice(0, 6)
                  .map((place) => (
                    <Pressable
                      key={place.id}
                      onPress={() =>
                        void routeToDestination(
                          { latitude: place.latitude, longitude: place.longitude },
                          place.name,
                        )
                      }
                      onLongPress={() => {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        setManagePlaceTarget({
                          id: place.id,
                          name: place.name,
                          coords: {
                            latitude: place.latitude,
                            longitude: place.longitude,
                          },
                        });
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
                        style={[KIP_TYPOGRAPHY.footnote, { color: colors.text, flexShrink: 1 }]}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {splitPlaceLabel(place.name).title}
                      </Text>
                    </Pressable>
                  ))}
              </ScrollView>
            ) : null}

            {/* Google Maps Link / Coordinates Quick Action Card */}
            {inputFocused && searchLinkPreview && !activeRoute ? (
              <View
                style={[
                  styles.suggestionsCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    padding: KIP_SPACING.md,
                    gap: KIP_SPACING.sm,
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: KIP_SPACING.sm }}>
                  <PinIcon size={16} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[KIP_TYPOGRAPHY.subhead, { color: colors.text }]} numberOfLines={1}>
                      {searchLinkPreview.name}
                    </Text>
                    <Text
                      style={[
                        KIP_TYPOGRAPHY.footnote,
                        KIP_TABULAR_NUMS,
                        { color: colors.textSecondary },
                      ]}
                      numberOfLines={1}
                    >
                      {searchLinkPreview.coords
                        ? `${searchLinkPreview.coords.latitude.toFixed(5)}, ${searchLinkPreview.coords.longitude.toFixed(5)}`
                        : 'Expands short Google Maps link when online'}
                    </Text>
                  </View>
                </View>
                <View style={styles.previewActionsRow}>
                  <TactileButton
                    label="Route"
                    variant="primary"
                    size="sm"
                    onPress={() => void handleSubmitDestinationText()}
                    style={{ flex: 1 }}
                  />
                  <TactileButton
                    label="Add Pinpoint"
                    variant="secondary"
                    size="sm"
                    icon={<PinIcon size={14} color={colors.primary} />}
                    onPress={() => void handleSearchLinkAsPinpoint()}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            ) : null}

            {/* Clean Elevated Suggestions Dropdown (Hairline Dividers, Zero Nested Boxes) */}
            {inputFocused && !searchLinkPreview && candidates.length > 0 && !activeRoute ? (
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

            {/* Clean Status Pill: only shown when routing or Offline */}
            {!inputFocused && hasDownloadedMap && (routingBusy || isOffline) ? (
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
                <Text
                  style={[
                    KIP_TYPOGRAPHY.footnote,
                    { color: colors.accent, flexShrink: 1 },
                  ]}
                  numberOfLines={2}
                  ellipsizeMode="tail"
                >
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
              bottom:
                (activeRoute
                  ? isNavigating
                    ? 144
                    : routeAlternatives.length > 1
                      ? 236
                      : 196
                  : KIP_SPACING.lg) + tabBarClearance,
            },
          ]}
        >
          {!isNavigating && !pinpointMode ? (
            <TactilePressable
              onPress={() => {
                const startCoords =
                  activeDestinationCoords ?? mapCenterRef.current ?? effectiveOrigin;
                if (!startCoords) {
                  setNotice('Waiting for GPS lock before opening Pinpoint Mode.');
                  return;
                }
                setInputFocused(false);
                Keyboard.dismiss();
                setPinpointCoords(startCoords);
                setPinpointPresetName(activeDestinationName ?? '');
                setPinpointLinkInput('');
                setPinpointMode(true);
              }}
              haptic="light"
              accessibilityLabel="Open Pinpoint Mode"
              contentStyle={[
                styles.mapFab,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <PlusIcon size={20} color={colors.text} />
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
          style={[styles.scaleBarWrap, { bottom: KIP_SPACING.lg + tabBarClearance }]}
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
          bottomOffset={tabBarClearance}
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
              paddingBottom: tabBarClearance + KIP_SPACING.lg,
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
                <Pressable
                  onPress={() => setExpandRouteTitle((v) => !v)}
                  style={{ flex: 1 }}
                  accessibilityLabel="Toggle full destination details"
                >
                  {(() => {
                    const parsed = splitPlaceLabel(
                      activeDestinationName ?? 'Destination',
                    );
                    return (
                      <>
                        <Text
                          style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}
                          numberOfLines={expandRouteTitle ? 3 : 1}
                          ellipsizeMode="tail"
                        >
                          {expandRouteTitle
                            ? activeDestinationName ?? 'Destination'
                            : parsed.title}
                        </Text>
                        {!expandRouteTitle && parsed.subtitle ? (
                          <Text
                            style={[
                              KIP_TYPOGRAPHY.footnote,
                              { color: colors.textSecondary, marginTop: 2 },
                            ]}
                            numberOfLines={1}
                            ellipsizeMode="tail"
                          >
                            {parsed.subtitle}
                          </Text>
                        ) : null}
                        {expandRouteTitle && activeDestinationCoords ? (
                          <Text
                            style={[
                              KIP_TYPOGRAPHY.caption,
                              KIP_TABULAR_NUMS,
                              { color: colors.textSecondary, marginTop: 2 },
                            ]}
                          >
                            {activeDestinationCoords.latitude.toFixed(5)},{' '}
                            {activeDestinationCoords.longitude.toFixed(5)}
                          </Text>
                        ) : null}
                      </>
                    );
                  })()}
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.subhead,
                      KIP_TABULAR_NUMS,
                      { color: colors.textSecondary, marginTop: 2 },
                    ]}
                  >
                    {formatDistance(activeRoute.distanceMeters, units)} ·{' '}
                    {activeRoute.calculatedOffline ? 'Offline estimate' : 'Road route'}
                  </Text>
                </Pressable>
                <TactilePressable
                  onPress={handleClearRoute}
                  accessibilityLabel="Close route preview"
                  contentStyle={styles.iconHit}
                >
                  <CloseIcon size={20} color={colors.textSecondary} />
                </TactilePressable>
              </View>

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
                          {idx === 0 ? 'Shortest' : `Alt ${idx + 1}`} ·{' '}
                          {formatDistance(alt.distanceMeters, units)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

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
                {activeDestinationCoords ? (
                  <TactileButton
                    label="Maps"
                    variant="secondary"
                    size="md"
                    onPress={() => {
                      void Linking.openURL(
                        buildGoogleMapsUrl(activeDestinationCoords),
                      ).catch(() => {
                        setNotice('Could not open Google Maps on this device.');
                      });
                    }}
                  />
                ) : null}
              </View>
            </View>
          )}
        </View>
      ) : null}
      {/* Manage Single Saved Pinpoint Modal (replaces 5-button Android Alert) */}
      <Modal
        visible={Boolean(managePlaceTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setManagePlaceTarget(null)}
      >
        <Pressable
          style={styles.wrapBackdrop}
          onPress={() => setManagePlaceTarget(null)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.wrapCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.primary }]}>
              SAVED PINPOINT
            </Text>
            <Text
              style={[KIP_TYPOGRAPHY.title2, { color: colors.text, marginTop: 4 }]}
              numberOfLines={2}
            >
              {managePlaceTarget?.name ?? ''}
            </Text>
            {managePlaceTarget ? (
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  KIP_TABULAR_NUMS,
                  { color: colors.textSecondary, marginTop: 2 },
                ]}
              >
                {managePlaceTarget.coords.latitude.toFixed(5)},{' '}
                {managePlaceTarget.coords.longitude.toFixed(5)}
              </Text>
            ) : null}
            <View style={{ gap: KIP_SPACING.sm, marginTop: KIP_SPACING.md }}>
              <TactileButton
                label="Move Pinpoint"
                variant="secondary"
                size="md"
                fullWidth
                onPress={() => {
                  if (!managePlaceTarget) return;
                  const target = managePlaceTarget;
                  setManagePlaceTarget(null);
                  setPinpointCoords(target.coords);
                  setPinpointPresetName(target.name);
                  setPinpointLinkInput('');
                  setPinpointMode(true);
                  setRecenterNonce((n) => n + 1);
                }}
              />
              <TactileButton
                label="Rename"
                variant="secondary"
                size="md"
                fullWidth
                onPress={() => {
                  if (!managePlaceTarget) return;
                  const target = managePlaceTarget;
                  setManagePlaceTarget(null);
                  openSavePlaceModal(target.name, target.coords);
                }}
              />
              <TactileButton
                label="Open in Google Maps"
                variant="secondary"
                size="md"
                fullWidth
                onPress={() => {
                  if (!managePlaceTarget) return;
                  const coords = managePlaceTarget.coords;
                  setManagePlaceTarget(null);
                  void Linking.openURL(buildGoogleMapsUrl(coords)).catch(() => {
                    setNotice('Could not open Google Maps on this device.');
                  });
                }}
              />
              <TactileButton
                label="Delete Pinpoint"
                variant="destructive"
                size="md"
                fullWidth
                onPress={() => {
                  if (!managePlaceTarget) return;
                  const target = managePlaceTarget;
                  setManagePlaceTarget(null);
                  removeSavedPlace(target.id);
                  setNotice(`Deleted "${splitPlaceLabel(target.name).title}".`);
                }}
              />
              <TactileButton
                label="Cancel"
                variant="secondary"
                size="md"
                fullWidth
                onPress={() => setManagePlaceTarget(null)}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Saved Pinpoints List Modal (from 3-dot menu) */}
      <Modal
        visible={savedListModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSavedListModalOpen(false)}
      >
        <Pressable
          style={styles.wrapBackdrop}
          onPress={() => setSavedListModalOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.wrapCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                maxHeight: '75%',
              },
            ]}
          >
            <View style={styles.dragHeaderRow}>
              <Text style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}>
                Saved Pinpoints
              </Text>
              <TactilePressable
                onPress={() => setSavedListModalOpen(false)}
                accessibilityLabel="Close saved pinpoints"
                contentStyle={styles.iconHit}
              >
                <CloseIcon size={18} color={colors.textSecondary} />
              </TactilePressable>
            </View>
            {savedPlaces.filter((p) => !p.deletedAt).length === 0 ? (
              <Text
                style={[
                  KIP_TYPOGRAPHY.body,
                  { color: colors.textSecondary, marginTop: KIP_SPACING.md },
                ]}
              >
                No saved pinpoints yet. Use + to add one.
              </Text>
            ) : (
              <ScrollView style={{ marginTop: KIP_SPACING.sm }}>
                {savedPlaces
                  .filter((p) => !p.deletedAt)
                  .map((place, idx) => (
                    <View
                      key={place.id}
                      style={[
                        styles.suggestionRow,
                        {
                          borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                          borderTopColor: colors.separator,
                          paddingHorizontal: 0,
                        },
                      ]}
                    >
                      <Pressable
                        onPress={() => {
                          setSavedListModalOpen(false);
                          void routeToDestination(
                            { latitude: place.latitude, longitude: place.longitude },
                            place.name,
                          );
                        }}
                        style={{ flex: 1 }}
                      >
                        <Text
                          style={[KIP_TYPOGRAPHY.subhead, { color: colors.text }]}
                          numberOfLines={1}
                          ellipsizeMode="tail"
                        >
                          {splitPlaceLabel(place.name).title}
                        </Text>
                        <Text
                          style={[
                            KIP_TYPOGRAPHY.caption,
                            KIP_TABULAR_NUMS,
                            { color: colors.textSecondary },
                          ]}
                          numberOfLines={1}
                        >
                          {place.latitude.toFixed(4)}, {place.longitude.toFixed(4)}
                        </Text>
                      </Pressable>
                      <TactileButton
                        label="Delete"
                        variant="destructive"
                        size="sm"
                        onPress={() => {
                          removeSavedPlace(place.id);
                          setNotice(`Deleted "${splitPlaceLabel(place.name).title}".`);
                        }}
                      />
                    </View>
                  ))}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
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
            {saveModalTarget ? (
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  KIP_TABULAR_NUMS,
                  { color: colors.textSecondary, marginTop: 2 },
                ]}
              >
                {saveModalTarget.coords.latitude.toFixed(5)},{' '}
                {saveModalTarget.coords.longitude.toFixed(5)}
              </Text>
            ) : null}
            <TextInput
              value={savePlaceName}
              onChangeText={setSavePlaceName}
              placeholder="Type a name (e.g. Home, Work, Gym)"
              placeholderTextColor={colors.textTertiary}
              autoFocus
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
  searchMenuOverlay: {
    position: 'absolute',
    top: 56,
    right: 0,
    width: 220,
    marginTop: 0,
    zIndex: 60,
    elevation: 14,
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
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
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
    maxWidth: 148,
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
