import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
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
    name: 'Navigation & Arrival',
    description: 'Arrival alerts, off-route recalculations, and saved journeys.',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 220, 100, 220],
    lightColor: '#0B6E4F',
    enableVibrate: true,
  });
  await Notifications.setNotificationChannelAsync('kip-downloads', {
    name: 'Offline Maps & AI Models',
    description: 'SHA-256 verification and offline download completion alerts.',
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: '#0B6E4F',
  });
  await Notifications.setNotificationChannelAsync('kip-updates', {
    name: 'App Updates',
    description: 'Notifications when a newer KIP release is available.',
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

export async function ensureLocalNotificationsReady(): Promise<boolean> {
  await configureNotificationChannels();
  const existing = await Notifications.getPermissionsAsync();
  if (existing.status === 'granted') return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.status === 'granted';
}

export async function notifyTestNotification(): Promise<boolean> {
  const ok = await ensureLocalNotificationsReady();
  if (!ok) return false;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'KIP Notifications Active',
      body: 'Local offline alerts for GPS arrival, downloads, and app updates are working.',
      sound: true,
    },
    trigger:
      Platform.OS === 'android'
        ? { channelId: 'kip-navigation', seconds: 1, repeats: false }
        : null,
  });
  return true;
}

export async function notifyArrivalConfirmed(destinationName: string): Promise<void> {
  const ok = await ensureLocalNotificationsReady();
  if (!ok) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Arrived at Destination',
      body: `KIP confirmed your arrival at ${destinationName}.`,
      sound: true,
    },
    trigger:
      Platform.OS === 'android'
        ? { channelId: 'kip-navigation', seconds: 1, repeats: false }
        : null,
  });
}

export async function notifyOffRoute(distanceMeters: number): Promise<void> {
  const ok = await ensureLocalNotificationsReady();
  if (!ok) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Off-Route Detected',
      body: `You are ${Math.round(distanceMeters)}m off your offline route. Recalculating locally.`,
      sound: true,
    },
    trigger:
      Platform.OS === 'android'
        ? { channelId: 'kip-navigation', seconds: 1, repeats: false }
        : null,
  });
}

export async function notifyActivitySaved(title: string, distanceLabel: string): Promise<void> {
  const ok = await ensureLocalNotificationsReady();
  if (!ok) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Journey Saved Offline',
      body: `${title} (${distanceLabel}) is stored safely on your device.`,
      sound: true,
    },
    trigger:
      Platform.OS === 'android'
        ? { channelId: 'kip-navigation', seconds: 1, repeats: false }
        : null,
  });
}

export async function notifyDownloadVerified(resourceName: string): Promise<void> {
  const ok = await ensureLocalNotificationsReady();
  if (!ok) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Offline Resource Ready',
      body: `${resourceName} passed SHA-256 verification and is ready offline.`,
      sound: true,
    },
    trigger:
      Platform.OS === 'android'
        ? { channelId: 'kip-downloads', seconds: 1, repeats: false }
        : null,
  });
}

export async function notifyAppUpdateAvailable(version: string): Promise<void> {
  const ok = await ensureLocalNotificationsReady();
  if (!ok) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `KIP v${version} Available`,
      body: 'Open Maps & Setup → App Update to download and install in-place.',
      sound: true,
    },
    trigger:
      Platform.OS === 'android'
        ? { channelId: 'kip-updates', seconds: 1, repeats: false }
        : null,
  });
}
