import { Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system';
import * as Updates from 'expo-updates';
import { notifyAppUpdateAvailable } from './notifications';

export interface OtaCheckResult {
  supported: boolean;
  isAvailable: boolean;
  updateId: string | null;
}

export async function checkForOtaUpdate(): Promise<OtaCheckResult> {
  if (__DEV__ || !Updates.isEnabled) {
    return { supported: false, isAvailable: false, updateId: null };
  }
  try {
    const res = await Updates.checkForUpdateAsync();
    return {
      supported: true,
      isAvailable: res.isAvailable,
      updateId: res.manifest?.id ?? null,
    };
  } catch {
    return { supported: true, isAvailable: false, updateId: null };
  }
}

export async function fetchAndApplyOtaUpdate(): Promise<{ ok: boolean; error?: string }> {
  if (__DEV__ || !Updates.isEnabled) {
    return { ok: false, error: 'Instant OTA updates are only active in release builds.' };
  }
  try {
    const fetched = await Updates.fetchUpdateAsync();
    if (!fetched.isNew) {
      return { ok: false, error: 'Already running the latest instant update.' };
    }
    await Updates.reloadAsync();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to apply instant update.',
    };
  }
}

const GITHUB_RELEASES_LATEST_URL =
  'https://api.github.com/repos/carlotata/KIP/releases/latest';

export interface AppReleaseInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string | null;
  htmlUrl: string;
  apkDownloadUrl: string | null;
  apkSizeBytes: number | null;
}

export function getCurrentAppVersion(): string {
  return Constants.expoConfig?.version ?? '0.2.12';
}

function normalizeSemver(version: string): [number, number, number] {
  const cleaned = version.trim().replace(/^v/i, '').split('-')[0] ?? '0.0.0';
  const parts = cleaned.split('.').map((n) => {
    const parsed = Number.parseInt(n, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  });
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

/**
 * Returns > 0 if `latest` is newer than `current`, 0 if equal, < 0 if older.
 */
export function compareSemver(current: string, latest: string): number {
  const [cMaj, cMin, cPat] = normalizeSemver(current);
  const [lMaj, lMin, lPat] = normalizeSemver(latest);
  if (lMaj !== cMaj) return lMaj - cMaj;
  if (lMin !== cMin) return lMin - cMin;
  return lPat - cPat;
}

export async function checkForAppUpdate(options?: {
  notifyIfAvailable?: boolean;
}): Promise<AppReleaseInfo> {
  const currentVersion = getCurrentAppVersion();
  const res = await fetch(GITHUB_RELEASES_LATEST_URL, {
    headers: { Accept: 'application/vnd.github+json' },
  });

  if (!res.ok) {
    throw new Error(`Unable to reach KIP releases (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as {
    tag_name?: string;
    name?: string;
    body?: string;
    published_at?: string;
    html_url?: string;
    assets?: Array<{
      name?: string;
      browser_download_url?: string;
      size?: number;
    }>;
  };

  const latestVersion = (data.tag_name ?? currentVersion).replace(/^v/i, '');
  const hasUpdate = compareSemver(currentVersion, latestVersion) > 0;
  const apkAsset = data.assets?.find((a) =>
    a.name?.toLowerCase().endsWith('.apk'),
  );

  if (hasUpdate && options?.notifyIfAvailable) {
    void notifyAppUpdateAvailable(latestVersion);
  }

  return {
    currentVersion,
    latestVersion,
    hasUpdate,
    releaseName: data.name ?? `KIP v${latestVersion}`,
    releaseNotes:
      data.body?.trim() ||
      'Includes offline map improvements, UI refinements, and stability fixes.',
    publishedAt: data.published_at ?? null,
    htmlUrl: data.html_url ?? 'https://github.com/carlotata/KIP/releases/latest',
    apkDownloadUrl: apkAsset?.browser_download_url ?? null,
    apkSizeBytes: apkAsset?.size ?? null,
  };
}

let activeDownload: FileSystem.DownloadResumable | null = null;

export async function cancelApkUpdateDownload(): Promise<void> {
  if (activeDownload) {
    try {
      await activeDownload.pauseAsync();
    } catch {
      // Ignore cancel errors
    }
    activeDownload = null;
  }
}

const TRUSTED_APK_HOST_RE = /^(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)$/i;

export function isTrustedApkDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && TRUSTED_APK_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Downloads the release APK into app cache and invokes Android's in-place
 * package installer so users upgrade without uninstalling or losing SQLite data.
 */
export async function downloadAndInstallApkUpdate(
  apkUrl: string,
  onProgress: (fraction: number) => void,
): Promise<{ ok: boolean; localUri?: string; error?: string }> {
  if (!isTrustedApkDownloadUrl(apkUrl)) {
    return { ok: false, error: 'Blocked untrusted APK download host.' };
  }

  if (Platform.OS !== 'android') {
    await Linking.openURL(apkUrl);
    return { ok: true };
  }

  const targetUri = `${FileSystem.cacheDirectory ?? ''}kip-update.apk`;
  try {
    activeDownload = FileSystem.createDownloadResumable(
      apkUrl,
      targetUri,
      {},
      (prog) => {
        if (prog.totalBytesExpectedToWrite > 0) {
          onProgress(
            Math.min(
              1,
              prog.totalBytesWritten / prog.totalBytesExpectedToWrite,
            ),
          );
        }
      },
    );

    const result = await activeDownload.downloadAsync();
    activeDownload = null;
    if (!result?.uri) {
      return { ok: false, error: 'Download did not complete.' };
    }

    const contentUri = await FileSystem.getContentUriAsync(result.uri);
    const canOpen = await Linking.canOpenURL(contentUri);
    if (canOpen) {
      await Linking.openURL(contentUri);
      return { ok: true, localUri: result.uri };
    }

    await Linking.openURL(apkUrl);
    return { ok: true, localUri: result.uri };
  } catch (err) {
    activeDownload = null;
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to download or launch APK installer.',
    };
  }
}
