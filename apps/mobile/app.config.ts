import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'KIP',
  slug: 'kip-pathfinder',
  scheme: 'kip',
  version: '1.0.36',
  runtimeVersion: '1.0.36',
  updates: {
    enabled: true,
    checkAutomatically: 'ON_LOAD',
    fallbackToCacheTimeout: 0,
    url:
      process.env.EXPO_PUBLIC_OTA_URL ??
      'https://kipways.vercel.app/ota/manifest.json',
  },
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/kip/icon.png',
  splash: {
    image: './assets/kip/splash.png',
    resizeMode: 'contain',
    backgroundColor: '#EEF1EA',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'app.kip.pathfinder',
    buildNumber: '79',
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        'KIP uses your location to display your position on offline maps, calculate local routes, and detect arrival.',
      NSLocationAlwaysAndWhenInUseUsageDescription:
        'KIP uses background location only while you are actively recording a GPS activity or navigating with the screen off.',
      UIBackgroundModes: ['location'],
    },
  },
  android: {
    package: 'app.kip.pathfinder',
    versionCode: 79,
    allowBackup: false,
    adaptiveIcon: {
      foregroundImage: './assets/kip/adaptive-icon.png',
      backgroundColor: '#0B6E4F',
    },
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
    permissions: [
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
      'ACCESS_BACKGROUND_LOCATION',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_LOCATION',
      'POST_NOTIFICATIONS',
      'REQUEST_INSTALL_PACKAGES',
    ],
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    [
      'expo-notifications',
      {
        icon: './assets/kip/icon.png',
        color: '#0B6E4F',
      },
    ],
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission:
          'Allow KIP to track your active GPS journeys even when your screen is locked.',
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    '@maplibre/maplibre-react-native',
    './plugins/withKipWidget',
  ],
  web: {
    favicon: './assets/kip/favicon.png',
  },
  extra: {
    brand: {
      name: 'KIP',
      fullName: 'Knowledgeable Intelligent Pathfinder',
      tagline: 'FIND YOUR WAY. KEEP YOUR JOURNEY.',
    },
  },
};

export default config;
