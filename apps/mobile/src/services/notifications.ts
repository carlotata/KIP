import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

let channelsConfigured = false;

/**
 * Configures Android notification channels and requests permission.
 * Works 100% offline — zero cloud push dependency.
 */
export async function ensureLocalNotificationsReady(): Promise<boolean> {
  if (Platform.OS === 'android' && !channelsConfigured) {
    await Notifications.setNotificationChannelAsync('kip-navigation', {
      name: 'Navigation & Arrival',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 100, 200],
      lightColor: '#A6E8CF',
    });
    await Notifications.setNotificationChannelAsync('kip-downloads', {
      name: 'Offline Maps & AI Models',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    channelsConfigured = true;
  }

  const existing = await Notifications.getPermissionsAsync();
  if (existing.status === 'granted') return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.status === 'granted';
}

export async function notifyArrivalConfirmed(destinationName: string): Promise<void> {
  const ok = await ensureLocalNotificationsReady();
  if (!ok) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Arrived at Destination',
      body: `KIP confirmed your arrival at ${destinationName}.`,
    },
    trigger: null,
  });
}

export async function notifyOffRoute(distanceMeters: number): Promise<void> {
  const ok = await ensureLocalNotificationsReady();
  if (!ok) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Off-Route Detected',
      body: `You are ${Math.round(distanceMeters)}m off your offline route. Recalculating locally.`,
    },
    trigger: null,
  });
}

export async function notifyActivitySaved(title: string, distanceLabel: string): Promise<void> {
  const ok = await ensureLocalNotificationsReady();
  if (!ok) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Journey Saved Offline',
      body: `${title} (${distanceLabel}) is stored safely on your device.`,
    },
    trigger: null,
  });
}

export async function notifyDownloadVerified(resourceName: string): Promise<void> {
  const ok = await ensureLocalNotificationsReady();
  if (!ok) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Offline Resource Ready',
      body: `${resourceName} passed SHA-256 verification and is ready offline.`,
    },
    trigger: null,
  });
}
