import { create } from 'zustand';
import type {
  AIModelSpec,
  ActivityRecord,
  ActivityType,
  AppSettings,
  ChatMessage,
  Coordinates,
  Destination,
  MascotState,
  OfflineRegion,
  PrivacyZone,
  RouteResult,
  SavedPlace,
  UserProfile,
} from '@kip/shared-types';
import { DEFAULT_ARRIVAL_CONFIG } from '@kip/activity-core';
import { CURATED_GGUF_MODELS } from '../features/ai/deviceCapability';
import {
  clearAllMessagesInDb,
  deletePrivacyZone,
  persistActivity,
  persistKeyValue,
  persistMessage,
  persistPrivacyZone,
  persistSavedPlace,
  persistSettings,
  softDeleteActivity,
  softDeleteSavedPlace,
  type HydratedKipData,
} from '../database/repository';

export interface KipAppState {
  initialized: boolean;
  hydrated: boolean;
  onboardingCompleted: boolean;
  legalAccepted: boolean;
  isOffline: boolean;
  mascotState: MascotState;
  currentLocation: Coordinates | null;
  gpsAccuracyMeters: number | null;
  user: UserProfile;
  settings: AppSettings;
  offlineRegions: OfflineRegion[];
  offlineDestinations: Destination[];
  savedPlaces: SavedPlace[];
  privacyZones: PrivacyZone[];
  activities: ActivityRecord[];
  activeActivity: ActivityRecord | null;
  activeRoute: RouteResult | null;
  activeDestinationName: string | null;
  activeDestinationCoords: Coordinates | null;
  isNavigating: boolean;
  focusedPlaceId: string | null;
  aiModels: AIModelSpec[];
  loadedAiModelId: string | null;
  messages: ChatMessage[];

  markHydrated: () => void;
  completeOnboarding: () => void;
  acceptLegalTerms: () => void;
  setIsOffline: (offline: boolean) => void;
  setMascotState: (state: MascotState) => void;
  setCurrentLocation: (coords: Coordinates, accuracyMeters: number) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  setOfflineRegions: (regions: OfflineRegion[]) => void;
  upsertOfflineRegion: (region: OfflineRegion, places?: Destination[]) => void;
  removeOfflineRegion: (regionId: string) => void;
  addSavedPlace: (place: SavedPlace) => void;
  updateSavedPlace: (
    placeId: string,
    patch: Partial<Pick<SavedPlace, 'name' | 'label' | 'notes'>>,
  ) => void;
  removeSavedPlace: (placeId: string) => void;
  setFocusedPlaceId: (placeId: string | null) => void;
  addPrivacyZone: (zone: PrivacyZone) => void;
  removePrivacyZone: (zoneId: string) => void;
  setActiveActivity: (activity: ActivityRecord | null) => void;
  saveCompletedActivity: (activity: ActivityRecord) => void;
  removeActivity: (activityId: string) => void;
  setActiveRoute: (
    route: RouteResult | null,
    destinationName?: string | null,
    destinationCoords?: Coordinates | null,
    preserveNavigating?: boolean,
  ) => void;
  setIsNavigating: (isNavigating: boolean) => void;
  pendingDestination: { name: string; coords: Coordinates } | null;
  setPendingDestination: (dest: { name: string; coords: Coordinates } | null) => void;
  appendMessage: (msg: ChatMessage) => void;
  clearMessages: () => void;
  setAiModels: (models: AIModelSpec[]) => void;
  updateAiModel: (modelId: string, patch: Partial<AIModelSpec>) => void;
  setLoadedAiModel: (modelId: string | null) => void;
  hydrateFromDisk: (data: HydratedKipData) => void;
}

const LOCAL_DEVICE_PROFILE: UserProfile = {
  id: 'local-device',
  username: 'local',
  displayName: 'Local Explorer',
  email: null,
  avatarUrl: null,
  bio: null,
  isGuest: true,
  defaultVisibility: 'private',
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  units: 'metric',
  defaultActivityType: 'walking',
  defaultRoutingProfile: 'walking',
  defaultActivityVisibility: 'private',
  arrivalConfig: DEFAULT_ARRIVAL_CONFIG,
  reducedMotionOverride: null,
  backgroundTrackingEnabled: true,
  offlineOnlyMode: true,
  cloudSyncEnabled: false,
  selectedAiModelId: null,
};

function parsePersistedRegions(persistedJson: string | null): OfflineRegion[] {
  if (!persistedJson) return [];
  try {
    const parsed = JSON.parse(persistedJson) as OfflineRegion[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parsePersistedDestinations(persistedJson: string | null): Destination[] {
  if (!persistedJson) return [];
  try {
    const parsed = JSON.parse(persistedJson) as Destination[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const useKipStore = create<KipAppState>((set) => ({
  initialized: true,
  hydrated: false,
  onboardingCompleted: false,
  legalAccepted: false,
  isOffline: true,
  mascotState: 'idle',
  currentLocation: null,
  gpsAccuracyMeters: null,
  user: LOCAL_DEVICE_PROFILE,
  settings: DEFAULT_SETTINGS,
  offlineRegions: [],
  offlineDestinations: [],
  savedPlaces: [],
  privacyZones: [],
  activities: [],
  pendingDestination: null,
  setPendingDestination: (pendingDestination) => set({ pendingDestination }),
  activeActivity: null,
  activeRoute: null,
  activeDestinationName: null,
  activeDestinationCoords: null,
  isNavigating: false,
  focusedPlaceId: null,
  aiModels: CURATED_GGUF_MODELS,
  loadedAiModelId: null,
  messages: [],

  markHydrated: () => set({ hydrated: true }),
  completeOnboarding: () => {
    void persistKeyValue('onboarding_completed', 'true').catch(() => {});
    set({ onboardingCompleted: true });
  },
  acceptLegalTerms: () => {
    void persistKeyValue('legal_accepted_v1', 'true').catch(() => {});
    set({ legalAccepted: true });
  },
  setIsOffline: (isOffline) => set({ isOffline }),
  setMascotState: (mascotState) => set({ mascotState }),
  setCurrentLocation: (coords, accuracyMeters) =>
    set({ currentLocation: coords, gpsAccuracyMeters: accuracyMeters }),
  updateSettings: (patch) =>
    set((s) => {
      const next: AppSettings = {
        ...s.settings,
        ...patch,
        theme: 'light',
        offlineOnlyMode: true,
        cloudSyncEnabled: false,
      };
      void persistSettings(next).catch(() => {});
      return { settings: next };
    }),
  setOfflineRegions: (offlineRegions) => {
    void persistKeyValue('offline_regions_v1', JSON.stringify(offlineRegions)).catch(() => {});
    set({ offlineRegions });
  },
  upsertOfflineRegion: (region, places = []) =>
    set((s) => {
      const exists = s.offlineRegions.some((r) => r.id === region.id);
      const next = exists
        ? s.offlineRegions.map((r) => (r.id === region.id ? region : r))
        : [region, ...s.offlineRegions];
      void persistKeyValue('offline_regions_v1', JSON.stringify(next)).catch(() => {});
      const mergedPlaces =
        places.length > 0
          ? [
              ...places,
              ...s.offlineDestinations.filter((d) => d.regionId !== region.id),
            ]
          : s.offlineDestinations;
      if (places.length > 0) {
        void persistKeyValue(
          'offline_destinations_v1',
          JSON.stringify(mergedPlaces),
        ).catch(() => {});
      }
      return { offlineRegions: next, offlineDestinations: mergedPlaces };
    }),
  removeOfflineRegion: (regionId) =>
    set((s) => {
      const next = s.offlineRegions.filter((r) => r.id !== regionId);
      const nextDest = s.offlineDestinations.filter((d) => d.regionId !== regionId);
      void persistKeyValue('offline_regions_v1', JSON.stringify(next)).catch(() => {});
      void persistKeyValue('offline_destinations_v1', JSON.stringify(nextDest)).catch(
        () => {},
      );
      return {
        offlineRegions: next,
        offlineDestinations: nextDest,
      };
    }),
  addSavedPlace: (place) =>
    set((s) => {
      void persistSavedPlace(place).catch(() => {});
      return { savedPlaces: [place, ...s.savedPlaces] };
    }),
  updateSavedPlace: (placeId, patch) =>
    set((s) => ({
      savedPlaces: s.savedPlaces.map((p) => {
        if (p.id !== placeId) return p;
        const next = { ...p, ...patch, updatedAt: Date.now() };
        void persistSavedPlace(next).catch(() => {});
        return next;
      }),
    })),
  removeSavedPlace: (placeId) =>
    set((s) => {
      void softDeleteSavedPlace(placeId).catch(() => {});
      return {
        savedPlaces: s.savedPlaces.filter((p) => p.id !== placeId),
        focusedPlaceId: s.focusedPlaceId === placeId ? null : s.focusedPlaceId,
      };
    }),
  setFocusedPlaceId: (focusedPlaceId) => set({ focusedPlaceId }),
  addPrivacyZone: (zone) =>
    set((s) => {
      void persistPrivacyZone(zone).catch(() => {});
      return { privacyZones: [zone, ...s.privacyZones] };
    }),
  removePrivacyZone: (zoneId) =>
    set((s) => {
      void deletePrivacyZone(zoneId).catch(() => {});
      return {
        privacyZones: s.privacyZones.filter((z) => z.id !== zoneId),
      };
    }),
  setActiveActivity: (activeActivity) => {
    const prev = useKipStore.getState().activeActivity;
    if (activeActivity) {
      void persistActivity(activeActivity).catch(() => {});
    } else if (prev) {
      void softDeleteActivity(prev.id).catch(() => {});
    }
    set({ activeActivity });
  },
  saveCompletedActivity: (activity) =>
    set((s) => {
      void persistActivity(activity).catch(() => {});
      return {
        activeActivity: null,
        activities: [activity, ...s.activities.filter((a) => a.id !== activity.id)],
      };
    }),
  removeActivity: (activityId) =>
    set((s) => {
      void softDeleteActivity(activityId).catch(() => {});
      return {
        activities: s.activities.filter((a) => a.id !== activityId),
      };
    }),
  setActiveRoute: (
    activeRoute,
    destinationName = null,
    destinationCoords = null,
    preserveNavigating = false,
  ) =>
    set((s) => ({
      activeRoute,
      activeDestinationName: activeRoute ? destinationName : null,
      activeDestinationCoords: activeRoute ? destinationCoords : null,
      isNavigating: activeRoute ? (preserveNavigating ? s.isNavigating : false) : false,
    })),
  setIsNavigating: (isNavigating) => set({ isNavigating }),
  appendMessage: (msg) =>
    set((s) => {
      void persistMessage(msg).catch(() => {});
      return { messages: [...s.messages, msg] };
    }),
  clearMessages: () => {
    void clearAllMessagesInDb().catch(() => {});
    set({ messages: [] });
  },
  setAiModels: (aiModels) => set({ aiModels }),
  updateAiModel: (modelId, patch) =>
    set((s) => ({
      aiModels: s.aiModels.map((m) => (m.id === modelId ? { ...m, ...patch } : m)),
    })),
  setLoadedAiModel: (loadedAiModelId) => set({ loadedAiModelId }),
  hydrateFromDisk: (data) =>
    set((s) => ({
      hydrated: true,
      onboardingCompleted: data.onboardingCompleted,
      legalAccepted: data.legalAccepted,
      offlineRegions: parsePersistedRegions(data.offlineRegionsJson),
      offlineDestinations: parsePersistedDestinations(data.offlineDestinationsJson),
      activities: data.activities,
      activeActivity: data.activeActivity,
      savedPlaces: data.savedPlaces,
      privacyZones: data.privacyZones,
      messages: data.messages,
      settings: data.settingsPatch
        ? {
            ...s.settings,
            ...data.settingsPatch,
            theme: 'light',
            offlineOnlyMode: true,
            cloudSyncEnabled: false,
          }
        : { ...s.settings, theme: 'light' },
    })),
}));

export function formatDistance(meters: number, units: 'metric' | 'imperial'): string {
  if (units === 'imperial') {
    const miles = meters / 1609.344;
    return miles >= 0.1 ? `${miles.toFixed(2)} mi` : `${Math.round(meters * 3.28084)} ft`;
  }
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  walking: 'Walking',
  running: 'Running',
  cycling: 'Cycling',
  hiking: 'Hiking',
  outdoor: 'Outdoor',
};
