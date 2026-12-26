import { create } from 'zustand';
import type {
  AIModelSpec,
  ActivityRecord,
  ActivityType,
  AppSettings,
  ChatMessage,
  Coordinates,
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
  persistActivity,
  persistMessage,
  persistPrivacyZone,
  persistSavedPlace,
  persistSettings,
  type HydratedKipData,
} from '../database/repository';

export interface KipAppState {
  initialized: boolean;
  onboardingCompleted: boolean;
  isOffline: boolean;
  mascotState: MascotState;
  currentLocation: Coordinates | null;
  gpsAccuracyMeters: number | null;
  user: UserProfile;
  settings: AppSettings;
  offlineRegions: OfflineRegion[];
  savedPlaces: SavedPlace[];
  privacyZones: PrivacyZone[];
  activities: ActivityRecord[];
  activeActivity: ActivityRecord | null;
  activeRoute: RouteResult | null;
  focusedPlaceId: string | null;
  aiModels: AIModelSpec[];
  loadedAiModelId: string | null;
  messages: ChatMessage[];

  completeOnboarding: () => void;
  setIsOffline: (offline: boolean) => void;
  setMascotState: (state: MascotState) => void;
  setCurrentLocation: (coords: Coordinates, accuracyMeters: number) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  setOfflineRegions: (regions: OfflineRegion[]) => void;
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
  setActiveRoute: (route: RouteResult | null) => void;
  appendMessage: (msg: ChatMessage) => void;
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

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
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

export const useKipStore = create<KipAppState>((set) => ({
  initialized: true,
  onboardingCompleted: false,
  isOffline: true,
  mascotState: 'idle',
  currentLocation: null,
  gpsAccuracyMeters: null,
  user: LOCAL_DEVICE_PROFILE,
  settings: DEFAULT_SETTINGS,
  offlineRegions: [],
  savedPlaces: [],
  privacyZones: [],
  activities: [],
  activeActivity: null,
  activeRoute: null,
  focusedPlaceId: null,
  aiModels: CURATED_GGUF_MODELS,
  loadedAiModelId: null,
  messages: [],

  completeOnboarding: () => set({ onboardingCompleted: true }),
  setIsOffline: (isOffline) => set({ isOffline }),
  setMascotState: (mascotState) => set({ mascotState }),
  setCurrentLocation: (coords, accuracyMeters) =>
    set({ currentLocation: coords, gpsAccuracyMeters: accuracyMeters }),
  updateSettings: (patch) =>
    set((s) => {
      const next = { ...s.settings, ...patch, offlineOnlyMode: true, cloudSyncEnabled: false };
      void persistSettings(next).catch(() => {});
      return { settings: next };
    }),
  setOfflineRegions: (offlineRegions) => set({ offlineRegions }),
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
    set((s) => ({
      savedPlaces: s.savedPlaces.filter((p) => p.id !== placeId),
      focusedPlaceId: s.focusedPlaceId === placeId ? null : s.focusedPlaceId,
    })),
  setFocusedPlaceId: (focusedPlaceId) => set({ focusedPlaceId }),
  addPrivacyZone: (zone) =>
    set((s) => {
      void persistPrivacyZone(zone).catch(() => {});
      return { privacyZones: [zone, ...s.privacyZones] };
    }),
  removePrivacyZone: (zoneId) =>
    set((s) => ({
      privacyZones: s.privacyZones.filter((z) => z.id !== zoneId),
    })),
  setActiveActivity: (activeActivity) => {
    if (activeActivity) {
      void persistActivity(activeActivity).catch(() => {});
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
    set((s) => ({
      activities: s.activities.filter((a) => a.id !== activityId),
    })),
  setActiveRoute: (activeRoute) => set({ activeRoute }),
  appendMessage: (msg) =>
    set((s) => {
      void persistMessage(msg).catch(() => {});
      return { messages: [...s.messages, msg] };
    }),
  setAiModels: (aiModels) => set({ aiModels }),
  updateAiModel: (modelId, patch) =>
    set((s) => ({
      aiModels: s.aiModels.map((m) => (m.id === modelId ? { ...m, ...patch } : m)),
    })),
  setLoadedAiModel: (loadedAiModelId) => set({ loadedAiModelId }),
  hydrateFromDisk: (data) =>
    set((s) => ({
      activities: data.activities,
      activeActivity: data.activeActivity,
      savedPlaces: data.savedPlaces,
      privacyZones: data.privacyZones,
      messages: data.messages,
      settings: data.settingsPatch
        ? { ...s.settings, ...data.settingsPatch, offlineOnlyMode: true, cloudSyncEnabled: false }
        : s.settings,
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
