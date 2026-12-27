import * as Location from 'expo-location';
import { persistKeyValue, readKeyValue } from '../../database/repository';

const PROMPTED_KEY = 'location_permission_prompted_v1';

let promptedThisSession = false;

/** Reads the current foreground location permission without asking the user. */
export async function hasForegroundLocationPermission(): Promise<boolean> {
  try {
    const current = await Location.getForegroundPermissionsAsync();
    return current.status === 'granted';
  } catch {
    return false;
  }
}

/**
 * Returns true when foreground location is allowed. It asks the OS only once:
 * if the user already granted or denied it, KIP never shows the prompt again.
 * The user can still turn it on later from Android/iOS Settings.
 */
export async function ensureForegroundLocationPermission(): Promise<boolean> {
  try {
    const current = await Location.getForegroundPermissionsAsync();
    if (current.status === 'granted') return true;
    if (current.status === 'denied') {
      // Denied already: do not nag. The user can change it in Settings.
      return false;
    }

    // Status is 'undetermined'. Ask only if KIP has never asked before.
    if (!promptedThisSession) {
      const stored = await readKeyValue(PROMPTED_KEY).catch(() => null);
      if (stored === 'true') return false;
    }
    promptedThisSession = true;
    void persistKeyValue(PROMPTED_KEY, 'true').catch(() => {});
    const asked = await Location.requestForegroundPermissionsAsync();
    return asked.status === 'granted';
  } catch {
    return false;
  }
}

/**
 * Returns true when background location is allowed. It asks only when the OS
 * still permits the prompt and the permission is not already granted.
 */
export async function ensureBackgroundLocationPermission(): Promise<boolean> {
  try {
    const current = await Location.getBackgroundPermissionsAsync();
    if (current.status === 'granted') return true;
    if (current.status === 'denied' && !current.canAskAgain) return false;
    if (current.status === 'denied') return false;
    const asked = await Location.requestBackgroundPermissionsAsync();
    return asked.status === 'granted';
  } catch {
    return false;
  }
}

export async function getBackgroundLocationPermission(): Promise<boolean> {
  try {
    const current = await Location.getBackgroundPermissionsAsync();
    return current.status === 'granted';
  } catch {
    return false;
  }
}
