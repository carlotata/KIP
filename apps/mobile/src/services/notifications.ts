import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let channelsConfigured = false;

export type NotificationPermState = 'granted' | 'denied' | 'undetermined';

/**
 * Configures Android notification channels (idempotent).
 * Works 100% offline — zero cloud push dependency.
 */
export async function configureNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsConfigured) return;
  await Notifications.setNotificationChannelAsync('kip-navigation', {
    name: 'Navigation and arrival',
    description: 'Arrival alerts and off-route warnings while you navigate.',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 220, 100, 220],
    lightColor: '#0B6E4F',
    enableVibrate: true,
  });
  await Notifications.setNotificationChannelAsync('kip-downloads', {
    name: 'Offline downloads',
    description: 'Alerts when an offline map or AI model finishes downloading.',
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: '#0B6E4F',
  });
  await Notifications.setNotificationChannelAsync('kip-updates', {
    name: 'App updates',
    description: 'Alerts when a newer KIP version is ready to install.',
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: '#0B6E4F',
  });
  channelsConfigured = true;
}

export async function getNotificationPermissionStatus(): Promise<NotificationPermState> {
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === 'granted') return 'granted';
    if (existing.status === 'denied') return 'denied';
    return 'undetermined';
  } catch {
    return 'undetermined';
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  await configureNotificationChannels();
  const existing = await Notifications.getPermissionsAsync();
  if (existing.status === 'granted') return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.status === 'granted';
}

/**
 * Returns true when KIP can show a local notification. It asks the OS only
 * when the permission is still undetermined, so KIP never nags the user.
 */
export async function ensureLocalNotificationsReady(): Promise<boolean> {
  await configureNotificationChannels();
  const existing = await Notifications.getPermissionsAsync();
  if (existing.status === 'granted') return true;
  if (existing.status === 'denied') return false;
  const req = await Notifications.requestPermissionsAsync();
  return req.status === 'granted';
}

async function presentLocal(
  channelId: 'kip-navigation' | 'kip-downloads' | 'kip-updates',
  title: string,
  body: string,
): Promise<void> {
  const ok = await ensureLocalNotificationsReady();
  if (!ok) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
      data: { channelId },
    },
    trigger:
      Platform.OS === 'android'
        ? { channelId, seconds: 1, repeats: false }
        : null,
  });
}

export async function notifyTestNotification(): Promise<boolean> {
  const ok = await ensureLocalNotificationsReady();
  if (!ok) return false;
  await presentLocal(
    'kip-navigation',
    'KIP alerts are on',
    'KIP will now tell you when you arrive, leave your route, or finish a download.',
  );
  return true;
}

export async function notifyArrivalConfirmed(destinationName: string): Promise<void> {
  await presentLocal(
    'kip-navigation',
    `You arrived at ${destinationName}`,
    'Navigation has ended and your trip is saved on this device.',
  );
}

export async function notifyOffRoute(distanceMeters: number): Promise<void> {
  await presentLocal(
    'kip-navigation',
    'You left the route',
    `You are about ${Math.round(distanceMeters)} m from the route. KIP is recalculating offline.`,
  );
}

export async function notifyActivitySaved(title: string, distanceLabel: string): Promise<void> {
  await presentLocal(
    'kip-navigation',
    'Trip saved',
    `${title} (${distanceLabel}) is stored on this device.`,
  );
}

/** Called when an offline map pack is saved and ready to use. */
export async function notifyMapDownloadReady(areaName: string): Promise<void> {
  await presentLocal(
    'kip-downloads',
    'Offline map ready',
    `${areaName} is saved on this device. You can open it without internet.`,
  );
}

/** Called when an offline map pack fails to finish. */
export async function notifyMapDownloadFailed(areaName: string, reason?: string): Promise<void> {
  await presentLocal(
    'kip-downloads',
    'Offline map not saved',
    `${areaName} did not finish. ${reason ?? 'Open KIP and try again.'}`,
  );
}

/** Called when the on-device AI model download is finished and active. */
export async function notifyModelDownloadReady(modelName: string): Promise<void> {
  await presentLocal(
    'kip-downloads',
    'Offline AI ready',
    `${modelName} is downloaded and ready. Open the Guide tab to chat.`,
  );
}

/** Older name kept for existing callers. */
export async function notifyDownloadVerified(resourceName: string): Promise<void> {
  await notifyModelDownloadReady(resourceName);
}

export async function notifyAppUpdateAvailable(version: string): Promise<void> {
  await presentLocal(
    'kip-updates',
    `KIP ${version} is available`,
    'Open KIP and tap Update in the Packs tab to install it. Your data stays on this device.',
  );
}
