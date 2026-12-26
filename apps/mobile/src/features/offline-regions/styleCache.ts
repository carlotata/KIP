import * as FileSystem from 'expo-file-system';
import type { OfflineRegion } from '@kip/shared-types';
import { MAP_STYLE_URL, MAP_STYLE_VERSION, absolutizeStyleUrls } from '../../config/mapStyle';
import { hasAnyMapTilesOnDevice } from './localRadiusPack';

const STYLE_DIR = `${FileSystem.documentDirectory ?? ''}kip_styles/`;

/**
 * The cached style file is versioned. A new style or host version never reads
 * the JSON saved for an older pack.
 */
export function getCachedStyleFilePath(): string {
  const safe = MAP_STYLE_VERSION.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${STYLE_DIR}style-${safe}.json`;
}

/**
 * Saves the style JSON on the device while the user is still online. All asset
 * URLs are made absolute first, so the map can open the style from a file.
 * Returns the file path, or null when the style could not be saved.
 */
export async function cacheMapStyleOnDevice(
  styleUrl: string = MAP_STYLE_URL,
): Promise<string | null> {
  if (!FileSystem.documentDirectory) return null;
  try {
    // A stuck style fetch must not hold up the pack save for minutes.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let res: Response;
    try {
      res = await fetch(styleUrl, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'KIP-Offline-Pathfinder/0.2',
        },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) return null;

    const style = (await res.json()) as Record<string, unknown>;
    if (style?.version !== 8) return null;

    const absolute = absolutizeStyleUrls(style, styleUrl);
    const dirInfo = await FileSystem.getInfoAsync(STYLE_DIR);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(STYLE_DIR, { intermediates: true });
    }

    const filePath = getCachedStyleFilePath();
    await FileSystem.writeAsStringAsync(filePath, JSON.stringify(absolute));
    return filePath;
  } catch {
    return null;
  }
}

/**
 * Loads the style for the regions on the device. A region downloaded before
 * v0.2.7 has no saved style, so the style is saved now, while the app is online.
 * Returns null when no region has tiles, or when the style cannot be saved yet.
 */
export async function ensureCachedMapStyle(
  regions: OfflineRegion[],
): Promise<Record<string, unknown> | null> {
  if (!hasAnyMapTilesOnDevice(regions)) return null;

  const cached = await loadCachedMapStyle();
  if (cached) return cached;

  const savedPath = await cacheMapStyleOnDevice();
  if (!savedPath) return null;

  return loadCachedMapStyle();
}

/** Reads the saved style JSON. Returns null when it is missing or not a valid style. */
export async function loadCachedMapStyle(): Promise<Record<string, unknown> | null> {
  if (!FileSystem.documentDirectory) return null;
  try {
    const filePath = getCachedStyleFilePath();
    const info = await FileSystem.getInfoAsync(filePath);
    if (!info.exists || info.isDirectory) return null;

    const raw = await FileSystem.readAsStringAsync(filePath);
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return parsed?.version === 8 ? parsed : null;
  } catch {
    return null;
  }
}
