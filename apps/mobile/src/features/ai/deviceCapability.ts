import type { AIModelSpec, DeviceCapabilities } from '@kip/shared-types';

export interface ModelCompatibilityReport {
  compatible: boolean;
  recommended: boolean;
  reason: string;
}

/**
 * Curated on-device GGUF model catalog sized for real consumer Android & iOS hardware.
 * Models are NEVER auto-downloaded without explicit user action.
 */
export const CURATED_GGUF_MODELS: AIModelSpec[] = [
  {
    id: 'qwen2.5-0.5b-instruct-q4_k_m',
    name: 'KIP Compact 0.5B (Q4_K_M)',
    family: 'Qwen2.5',
    quantization: 'Q4_K_M',
    parameterCountB: 0.5,
    fileSizeBytes: 398_000_000,
    minRamMb: 2048,
    recommendedRamMb: 3072,
    contextLength: 2048,
    downloadUrl:
      'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf',
    expectedSha256: 'VERIFY_FROM_SIGNED_MANIFEST',
    license: 'Apache-2.0',
    version: '2.5.0',
    localPath: null,
    status: 'available',
    downloadedBytes: 0,
  },
  {
    id: 'qwen2.5-1.5b-instruct-q4_k_m',
    name: 'KIP Pathfinder 1.5B (Q4_K_M)',
    family: 'Qwen2.5',
    quantization: 'Q4_K_M',
    parameterCountB: 1.5,
    fileSizeBytes: 1_120_000_000,
    minRamMb: 4096,
    recommendedRamMb: 6144,
    contextLength: 4096,
    downloadUrl:
      'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf',
    expectedSha256: 'VERIFY_FROM_SIGNED_MANIFEST',
    license: 'Apache-2.0',
    version: '2.5.0',
    localPath: null,
    status: 'available',
    downloadedBytes: 0,
  },
  {
    id: 'llama-3.2-3b-instruct-q4_k_m',
    name: 'KIP Explorer 3B (Q4_K_M)',
    family: 'Llama-3.2',
    quantization: 'Q4_K_M',
    parameterCountB: 3.0,
    fileSizeBytes: 2_020_000_000,
    minRamMb: 6144,
    recommendedRamMb: 8192,
    contextLength: 4096,
    downloadUrl:
      'https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf',
    expectedSha256: 'VERIFY_FROM_SIGNED_MANIFEST',
    license: 'Llama-3.2-Community',
    version: '3.2.0',
    localPath: null,
    status: 'available',
    downloadedBytes: 0,
  },
];

export function evaluateModelCompatibility(
  model: AIModelSpec,
  device: DeviceCapabilities,
): ModelCompatibilityReport {
  const requiredStorageMb = Math.ceil((model.fileSizeBytes / (1024 * 1024)) * 1.25);

  if (device.totalRamMb < model.minRamMb) {
    return {
      compatible: false,
      recommended: false,
      reason: `Requires at least ${Math.round(model.minRamMb / 1024)} GB RAM (device reports ${(device.totalRamMb / 1024).toFixed(1)} GB).`,
    };
  }

  if (device.freeStorageMb < requiredStorageMb) {
    return {
      compatible: false,
      recommended: false,
      reason: `Requires ~${requiredStorageMb} MB free storage (${Math.round(device.freeStorageMb)} MB available).`,
    };
  }

  const recommended =
    device.totalRamMb >= model.recommendedRamMb && device.cpuCores >= 4;

  return {
    compatible: true,
    recommended,
    reason: recommended
      ? 'Recommended for your device hardware.'
      : 'Compatible, though responses may be slower under low free memory.',
  };
}

export function selectRecommendedModel(
  models: AIModelSpec[],
  device: DeviceCapabilities,
): AIModelSpec | null {
  const compatible = models
    .map((model) => ({ model, report: evaluateModelCompatibility(model, device) }))
    .filter((entry) => entry.report.compatible);

  const recommended = compatible.filter((e) => e.report.recommended);
  const pool = recommended.length > 0 ? recommended : compatible;
  if (pool.length === 0) return null;

  // Pick the largest recommended model that fits comfortably
  pool.sort((a, b) => b.model.parameterCountB - a.model.parameterCountB);
  return pool[0]!.model;
}
