import * as FileSystem from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import type {
  OfflineRegion,
  OfflineResource,
  OfflineResourceStatus,
} from '@kip/shared-types';
import { hydrateRegionStatus } from './readiness';

export { computeRegionReadiness, hydrateRegionStatus } from './readiness';

export const DEFAULT_OFFLINE_MANIFEST_URL =
  'https://kipways.vercel.app/regions/manifest.json';

const OFFLINE_ROOT_DIR = `${FileSystem.documentDirectory ?? ''}kip_offline/`;

export interface ResourceProgressEvent {
  regionId: string;
  resourceId: string;
  downloadedBytes: number;
  expectedBytes: number;
  status: OfflineResourceStatus;
}

/**
 * Manages resumable downloads, SHA-256 integrity verification, storage accounting,
 * and deletion for KIP offline geographical resources.
 * Never bulk-downloads public OSM tile servers; downloads only from configured manifest URLs.
 */
export class OfflineRegionManager {
  private activeDownloads = new Map<string, FileSystem.DownloadResumable>();

  public async ensureRootDir(): Promise<void> {
    const info = await FileSystem.getInfoAsync(OFFLINE_ROOT_DIR);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(OFFLINE_ROOT_DIR, { intermediates: true });
    }
  }

  public getLocalResourcePath(regionId: string, resource: OfflineResource): string {
    const safeRegion = regionId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeType = resource.type.replace(/[^a-zA-Z0-9_-]/g, '_');
    return `${OFFLINE_ROOT_DIR}${safeRegion}/${safeType}_${resource.version}.dat`;
  }

  public async downloadResource(
    resource: OfflineResource,
    onProgress: (event: ResourceProgressEvent) => void,
  ): Promise<OfflineResource> {
    await this.ensureRootDir();
    const targetPath = this.getLocalResourcePath(resource.regionId, resource);
    const parentDir = targetPath.substring(0, targetPath.lastIndexOf('/'));
    await FileSystem.makeDirectoryAsync(parentDir, { intermediates: true });

    const resumable = FileSystem.createDownloadResumable(
      resource.downloadUrl,
      targetPath,
      {},
      (progress) => {
        onProgress({
          regionId: resource.regionId,
          resourceId: resource.id,
          downloadedBytes: progress.totalBytesWritten,
          expectedBytes: progress.totalBytesExpectedToWrite || resource.expectedBytes,
          status: 'downloading',
        });
      },
    );

    this.activeDownloads.set(resource.id, resumable);

    try {
      const result = await resumable.downloadAsync();
      if (!result || result.status < 200 || result.status >= 300) {
        return {
          ...resource,
          status: 'failed',
          errorMessage: `Download failed with HTTP status ${result?.status ?? 'unknown'}`,
          updatedAt: Date.now(),
        };
      }

      onProgress({
        regionId: resource.regionId,
        resourceId: resource.id,
        downloadedBytes: resource.expectedBytes,
        expectedBytes: resource.expectedBytes,
        status: 'verifying',
      });

      const verified = await this.verifyFileIntegrity(result.uri, resource.expectedSha256);
      if (!verified.valid) {
        await FileSystem.deleteAsync(result.uri, { idempotent: true });
        return {
          ...resource,
          localPath: null,
          status: 'corrupted',
          verifiedSha256: verified.actualSha256,
          errorMessage: 'SHA-256 checksum mismatch. Corrupted file was removed.',
          updatedAt: Date.now(),
        };
      }

      return {
        ...resource,
        localPath: result.uri,
        downloadedBytes: resource.expectedBytes,
        verifiedSha256: verified.actualSha256,
        status: 'ready',
        errorMessage: null,
        updatedAt: Date.now(),
      };
    } catch (err) {
      return {
        ...resource,
        status: 'failed',
        errorMessage: err instanceof Error ? err.message : 'Download interrupted',
        updatedAt: Date.now(),
      };
    } finally {
      this.activeDownloads.delete(resource.id);
    }
  }

  public async pauseDownload(resourceId: string): Promise<boolean> {
    const active = this.activeDownloads.get(resourceId);
    if (!active) return false;
    await active.pauseAsync();
    return true;
  }

  public async resumeDownload(resourceId: string): Promise<boolean> {
    const active = this.activeDownloads.get(resourceId);
    if (!active) return false;
    await active.resumeAsync();
    return true;
  }

  public async cancelDownload(resourceId: string): Promise<void> {
    const active = this.activeDownloads.get(resourceId);
    if (active) {
      await active.cancelAsync();
      this.activeDownloads.delete(resourceId);
    }
  }

  public async removeRegionFiles(regionId: string): Promise<void> {
    const safeRegion = regionId.replace(/[^a-zA-Z0-9_-]/g, '_');
    await FileSystem.deleteAsync(`${OFFLINE_ROOT_DIR}${safeRegion}`, { idempotent: true });
  }

  public async verifyFileIntegrity(
    fileUri: string,
    expectedSha256: string,
  ): Promise<{ valid: boolean; actualSha256: string }> {
    const content = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const actualSha256 = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      content,
    );
    if (!expectedSha256 || expectedSha256 === 'UNVERIFIED_DEV_ONLY') {
      return { valid: false, actualSha256 };
    }
    return {
      valid: actualSha256.toLowerCase() === expectedSha256.toLowerCase(),
      actualSha256,
    };
  }
}

let sharedManager: OfflineRegionManager | null = null;

export function getSharedOfflineRegionManager(): OfflineRegionManager {
  if (!sharedManager) {
    sharedManager = new OfflineRegionManager();
  }
  return sharedManager;
}

export async function fetchOfflineRegionManifest(
  manifestUrl?: string,
): Promise<OfflineRegion[]> {
  const url =
    manifestUrl ||
    process.env.EXPO_PUBLIC_OFFLINE_MANIFEST_URL ||
    DEFAULT_OFFLINE_MANIFEST_URL;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`Manifest request failed (HTTP ${res.status})`);
  }
  const data = (await res.json()) as { regions?: OfflineRegion[] };
  const raw = Array.isArray(data?.regions) ? data.regions : [];
  return raw.map((r) => hydrateRegionStatus(r));
}
