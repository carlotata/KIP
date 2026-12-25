import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'KIP',
  slug: 'kip-pathfinder',
  scheme: 'kip',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/kip/icon.png',
  splash: {
    image: './assets/kip/splash.png',
    resizeMode: 'contain',
    backgroundColor: '#101B20',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'app.kip.pathfinder',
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
    adaptiveIcon: {
      foregroundImage: './assets/kip/icon.png',
      backgroundColor: '#101B20',
    },
    permissions: [
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
      'ACCESS_BACKGROUND_LOCATION',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_LOCATION',
      'POST_NOTIFICATIONS',
    ],
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-secure-store',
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
  ],
  extra: {
    brand: {
      name: 'KIP',
      fullName: 'Knowledgeable Intelligent Pathfinder',
      tagline: 'FIND YOUR WAY. KEEP YOUR JOURNEY.',
    },
  },
};

export default config;
