import { create } from 'zustand';
import { persistKeyValue, readKeyValue } from '../../database/repository';
import {
  checkForAppUpdate,
  checkForOtaUpdate,
} from '../../services/appUpdater';

interface UpdatePromptState {
  visible: boolean;
  /** True as soon as a newer OTA or APK release is found. */
  available: boolean;
  /** Version string for the badge, or "instant" for an OTA update. */
  latestVersion: string | null;
  checked: boolean;
  open: () => void;
  close: () => void;
  setAvailable: (version: string | null, isInstant?: boolean) => void;
  setChecked: (checked: boolean) => void;
}

/**
 * One update popup for the whole app. Any screen can open it, and the root
 * layout renders it above the current screen.
 */
export const useUpdatePrompt = create<UpdatePromptState>((set) => ({
  visible: false,
  available: false,
  latestVersion: null,
  checked: false,
  open: () => set({ visible: true }),
  close: () => set({ visible: false }),
  setAvailable: (version, isInstant = false) =>
    set({
      available: Boolean(version),
      latestVersion: version ? (isInstant ? 'instant' : version) : null,
    }),
  setChecked: (checked) => set({ checked }),
}));

const SNOOZE_KEY = 'update_snooze_until_v1';
/** The user tapped Later; do not ask again for this long. */
const SNOOZE_MS = 24 * 60 * 60 * 1000;

export async function snoozeUpdatePrompt(): Promise<void> {
  await persistKeyValue(SNOOZE_KEY, String(Date.now() + SNOOZE_MS)).catch(() => {});
}

/**
 * Checks for a release. The "Update" badge turns on as soon as an update is
 * found, even when the popup is snoozed for the day. The popup opens on top
 * of the current screen unless the user hit Later in the last 24 hours.
 */
export async function maybeOpenUpdatePrompt(): Promise<void> {
  if (__DEV__) return;
  try {
    const stored = useUpdatePrompt.getState();
    const ota = await checkForOtaUpdate();
    if (ota.isAvailable) {
      stored.setAvailable('instant', true);
      if (!(await isSnoozed())) stored.open();
      stored.setChecked(true);
      return;
    }

    const release = await checkForAppUpdate({ notifyIfAvailable: true });
    if (release.hasUpdate) {
      stored.setAvailable(release.latestVersion);
      if (!(await isSnoozed())) stored.open();
    } else {
      stored.setAvailable(null);
    }
    stored.setChecked(true);
  } catch {
    // Offline or GitHub is unreachable. Try again on the next start.
    useUpdatePrompt.getState().setChecked(true);
  }
}

async function isSnoozed(): Promise<boolean> {
  const snoozedUntil = Number(await readKeyValue(SNOOZE_KEY).catch(() => null));
  return Number.isFinite(snoozedUntil) && snoozedUntil > Date.now();
}
