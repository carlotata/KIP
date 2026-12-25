import * as Linking from 'expo-linking';

export const KIP_CURRENT_VERSION = '0.1.0';
const GITHUB_LATEST_RELEASE_API = 'https://api.github.com/repos/carlotata/KIP/releases/latest';

export interface AppUpdateCheckResult {
  status: 'up_to_date' | 'update_available' | 'offline_or_unavailable';
  currentVersion: string;
  latestVersion: string | null;
  downloadUrl: string | null;
  releaseNotes: string | null;
  message: string;
}

function normalizeVersion(tag: string): number[] {
  return tag
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
}

export function isNewerVersion(candidate: string, current: string): boolean {
  const a = normalizeVersion(candidate);
  const b = normalizeVersion(current);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

/**
 * Checks GitHub Releases for a newer KIP Android APK.
 * Safe when offline: returns a clear offline_or_unavailable result without throwing.
 */
export async function checkForAppUpdate(
  currentVersion = KIP_CURRENT_VERSION,
): Promise<AppUpdateCheckResult> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(GITHUB_LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        status: 'offline_or_unavailable',
        currentVersion,
        latestVersion: null,
        downloadUrl: null,
        releaseNotes: null,
        message:
          res.status === 404
            ? 'No published GitHub Release yet. You are on the latest dev build.'
            : `Update server returned HTTP ${res.status}.`,
      };
    }

    const data = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      body?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    const latestTag = data.tag_name ?? currentVersion;
    const apkAsset = data.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));
    const downloadUrl = apkAsset?.browser_download_url ?? data.html_url ?? null;

    if (isNewerVersion(latestTag, currentVersion)) {
      return {
        status: 'update_available',
        currentVersion,
        latestVersion: latestTag,
        downloadUrl,
        releaseNotes: data.body ?? null,
        message: `New version ${latestTag} is available.`,
      };
    }

    return {
      status: 'up_to_date',
      currentVersion,
      latestVersion: latestTag,
      downloadUrl,
      releaseNotes: null,
      message: `KIP ${currentVersion} is up to date.`,
    };
  } catch {
    return {
      status: 'offline_or_unavailable',
      currentVersion,
      latestVersion: null,
      downloadUrl: null,
      releaseNotes: null,
      message: 'Cannot check for updates while offline. Core KIP features work without internet.',
    };
  }
}

export async function openUpdateDownload(url: string): Promise<void> {
  const canOpen = await Linking.canOpenURL(url);
  if (canOpen) {
    await Linking.openURL(url);
  }
}
