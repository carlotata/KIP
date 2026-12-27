import * as FileSystem from 'expo-file-system';
import type { AIModelSpec } from '@kip/shared-types';
import { KipLocalAIEngine } from './localAiEngine';

const MODELS_DIR = `${FileSystem.documentDirectory ?? ''}kip_models/`;

const sharedEngine = new KipLocalAIEngine();
const activeDownloads = new Map<string, FileSystem.DownloadResumable>();
let autoLoadPromise: Promise<AutoLoadResult> | null = null;

export interface AutoLoadResult {
  models: AIModelSpec[];
  loadedId: string | null;
}

export function getSharedLocalAiEngine(): KipLocalAIEngine {
  return sharedEngine;
}

export function getModelLocalPath(modelId: string): string {
  const safe = modelId.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${MODELS_DIR}${safe}.gguf`;
}

export async function ensureModelsDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(MODELS_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(MODELS_DIR, { intermediates: true });
  }
}

/**
 * Checks local disk for already-downloaded GGUF files so installed models survive app restarts.
 */
export async function scanInstalledModels(models: AIModelSpec[]): Promise<AIModelSpec[]> {
  const results = await Promise.all(
    models.map(async (m): Promise<AIModelSpec> => {
      const path = getModelLocalPath(m.id);
      try {
        const info = await FileSystem.getInfoAsync(path);
        const minValidBytes = Math.max(10_000_000, Math.floor(m.fileSizeBytes * 0.9));
        if (info.exists && !info.isDirectory && (info.size ?? 0) >= minValidBytes) {
          return {
            ...m,
            localPath: path,
            downloadedBytes: info.size ?? m.fileSizeBytes,
            status: sharedEngine.getStatus().loadedModel?.id === m.id ? 'loaded' : 'installed',
          };
        }
      } catch {
        // Ignore filesystem errors on unsupported platforms
      }
      return m;
    }),
  );
  return results;
}

/**
 * The single installed model is always active. If it is on disk but not in
 * memory, load it now. Repeated calls share one load job.
 */
export async function autoLoadInstalledModel(
  models: AIModelSpec[],
  alreadyScanned?: AIModelSpec[],
): Promise<AutoLoadResult> {
  if (autoLoadPromise) return autoLoadPromise;
  autoLoadPromise = (async (): Promise<AutoLoadResult> => {
    const scanned = alreadyScanned ?? (await scanInstalledModels(models));
    const installed = scanned.find((m) => (m.status === 'installed' || m.status === 'loaded') && m.localPath);
    if (installed) {
      try {
        await sharedEngine.loadModel(installed);
      } catch {
        // Keep it installed; the Guide tab retries when the user opens it.
      }
    }
    const loadedId = sharedEngine.getStatus().loadedModel?.id ?? null;
    const resolved = scanned.map((m): AIModelSpec => {
      if (loadedId && m.id === loadedId) return { ...m, status: 'loaded' };
      if (m.status === 'loaded') return { ...m, status: 'installed' };
      return m;
    });
    return { models: resolved, loadedId };
  })();
  try {
    return await autoLoadPromise;
  } finally {
    autoLoadPromise = null;
  }
}

export async function downloadGgufModel(
  model: AIModelSpec,
  onProgress: (downloadedBytes: number, totalBytes: number) => void,
): Promise<{ ok: boolean; localPath?: string; error?: string }> {
  if (activeDownloads.has(model.id)) {
    return { ok: false, error: 'Download is already in progress.' };
  }
  await ensureModelsDir();
  const targetPath = getModelLocalPath(model.id);

  const resumable = FileSystem.createDownloadResumable(
    model.downloadUrl,
    targetPath,
    {},
    (p) => {
      onProgress(
        p.totalBytesWritten,
        p.totalBytesExpectedToWrite > 0 ? p.totalBytesExpectedToWrite : model.fileSizeBytes,
      );
    },
  );

  activeDownloads.set(model.id, resumable);
  try {
    const res = await resumable.downloadAsync();
    if (!res || res.status < 200 || res.status >= 300) {
      await FileSystem.deleteAsync(targetPath, { idempotent: true });
      return { ok: false, error: `Download failed (HTTP ${res?.status ?? 'network error'}).` };
    }
    return { ok: true, localPath: res.uri };
  } catch (err) {
    await FileSystem.deleteAsync(targetPath, { idempotent: true }).catch(() => {});
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Download interrupted.',
    };
  } finally {
    activeDownloads.delete(model.id);
  }
}

export async function cancelGgufDownload(modelId: string): Promise<void> {
  const active = activeDownloads.get(modelId);
  if (active) {
    await active.cancelAsync();
    activeDownloads.delete(modelId);
  }
  await FileSystem.deleteAsync(getModelLocalPath(modelId), { idempotent: true });
}

export async function deleteGgufModel(model: AIModelSpec): Promise<void> {
  if (sharedEngine.getStatus().loadedModel?.id === model.id) {
    await sharedEngine.unload();
  }
  const path = model.localPath ?? getModelLocalPath(model.id);
  await FileSystem.deleteAsync(path, { idempotent: true });
}
