import { create } from 'zustand';
import { persistKeyValue, readKeyValue } from '../../database/repository';
import {
  checkForAppUpdate,
  checkForOtaUpdate,
} from '../../services/appUpdater';

interface UpdatePromptState {
  visible: boolean;
  open: () => void;
  close: () => void;
}

/**
 * One update popup for the whole app. Any screen can open it, and the root
 * layout renders it above the current screen.
 */
export const useUpdatePrompt = create<UpdatePromptState>((set) => ({
  visible: false,
  open: () => set({ visible: true }),
  close: () => set({ visible: false }),
}));

const SNOOZE_KEY = 'update_snooze_until_v1';
/** The user tapped Later; do not ask again for this long. */
const SNOOZE_MS = 24 * 60 * 60 * 1000;

export async function snoozeUpdatePrompt(): Promise<void> {
  await persistKeyValue(SNOOZE_KEY, String(Date.now() + SNOOZE_MS)).catch(() => {});
}

/**
 * Checks once per app start. It runs after the app is usable, so it never
 * blocks the map. If a release or instant update exists, the popup opens on
 * top of whatever screen the user is on. It stays quiet when the user hit
 * Later in the last 24 hours, and when the device is offline.
 */
export async function maybeOpenUpdatePrompt(): Promise<void> {
  if (__DEV__) return;
  try {
    const snoozedUntil = Number(await readKeyValue(SNOOZE_KEY));
    if (Number.isFinite(snoozedUntil) && snoozedUntil > Date.now()) return;

    const ota = await checkForOtaUpdate();
    if (ota.isAvailable) {
      useUpdatePrompt.getState().open();
      return;
    }

    const release = await checkForAppUpdate({ notifyIfAvailable: true });
    if (release.hasUpdate) {
      useUpdatePrompt.getState().open();
    }
  } catch {
    // Offline or GitHub is unreachable. Try again on the next start.
  }
}
