import type { AIModelSpec, ChatMessage } from '@kip/shared-types';
import { stripHiddenChainOfThought } from './toolRegistry';

export interface LlamaContextLike {
  completion(
    params: {
      messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      n_predict: number;
      temperature: number;
      stop?: string[];
    },
    onToken?: (token: { token: string }) => void,
  ): Promise<{ text: string }>;
  stopCompletion?(): Promise<void>;
  release(): Promise<void>;
}

export type LocalInferenceStatus =
  | 'no_model_installed'
  | 'model_not_loaded'
  | 'loading'
  | 'ready'
  | 'generating'
  | 'error';

export interface LocalInferenceResponse {
  ok: boolean;
  content: string;
  modelId: string | null;
  status: LocalInferenceStatus;
  recoveryAction?: string;
}

const KIP_SYSTEM_PROMPT =
  'You are KIP (Knowledgeable Intelligent Pathfinder), an offline GPS and travel assistant running locally on the user\'s phone. ' +
  'STRICT GROUNDING RULES:\n' +
  '1. ONLY state places, coordinates, distances, and trip stats that explicitly appear in the Authorized Local Context below.\n' +
  '2. NEVER invent, guess, or recall from memory any place names, malls, restaurants, addresses, routes, or numbers.\n' +
  '3. If the answer is not in the Authorized Local Context, reply briefly: "I don\'t have that in your offline map data yet. Try searching on the Map tab."\n' +
  '4. Keep replies concise (1-3 sentences).';

/**
 * On-device GGUF inference engine powered by llama.rn (llama.cpp).
 * STRICT HONESTY RULE: Never pretends the AI is working when no local model is loaded,
 * and NEVER silently falls back to any cloud LLM API.
 */
export class KipLocalAIEngine {
  private context: LlamaContextLike | null = null;
  private loadedModel: AIModelSpec | null = null;
  private status: LocalInferenceStatus = 'no_model_installed';
  private cancelled = false;

  public getStatus(): { status: LocalInferenceStatus; loadedModel: AIModelSpec | null } {
    return { status: this.status, loadedModel: this.loadedModel };
  }

  public async loadModel(
    model: AIModelSpec,
    contextLoader?: (modelPath: string, nCtx: number) => Promise<LlamaContextLike>,
  ): Promise<void> {
    if (!model.localPath) {
      this.status = 'no_model_installed';
      throw new Error(
        `Model "${model.name}" is not installed locally. Download it in Maps & Setup → Offline AI Models before loading.`,
      );
    }
    if (this.status === 'loading') {
      return;
    }
    if (this.loadedModel?.id === model.id && this.context && this.status === 'ready') {
      return;
    }

    await this.unload();
    this.status = 'loading';

    try {
      if (contextLoader) {
        this.context = await contextLoader(model.localPath, model.contextLength);
      } else {
        // Dynamic import of llama.rn native binding so tests/web environments stay decoupled
        const llama = await import('llama.rn');
        this.context = (await llama.initLlama({
          model: model.localPath,
          n_ctx: Math.min(model.contextLength, 4096),
          n_gpu_layers: 0,
        })) as unknown as LlamaContextLike;
      }

      this.loadedModel = { ...model, status: 'loaded' };
      this.status = 'ready';
    } catch (err) {
      this.status = 'error';
      this.context = null;
      this.loadedModel = null;
      throw new Error(
        `Failed to initialize local llama.cpp runtime for "${model.name}": ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  public async generateReply(params: {
    history: ChatMessage[];
    userPrompt: string;
    authorizedContextSummary: string;
    onToken?: (visibleTextSoFar: string) => void;
    maxTokens?: number;
  }): Promise<LocalInferenceResponse> {
    if (!this.context || !this.loadedModel) {
      return {
        ok: false,
        content:
          'No local AI model is currently loaded on this device. KIP will not send your prompt to the cloud.',
        modelId: null,
        status: this.status,
        recoveryAction: 'Open Maps & Setup → Offline AI Models to download and load a compatible GGUF model.',
      };
    }

    this.status = 'generating';
    this.cancelled = false;
    let rawAccumulated = '';

    try {
      const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
        {
          role: 'system',
          content: `${KIP_SYSTEM_PROMPT}\n\nAuthorized Local Context:\n${params.authorizedContextSummary}`,
        },
        ...params.history.slice(-8).map((m) => ({
          role: m.role,
          content: m.content,
        })),
        { role: 'user', content: params.userPrompt },
      ];

      const result = await this.context.completion(
        {
          messages,
          n_predict: params.maxTokens ?? 256,
          temperature: 0.1,
          stop: ['</s>', '<|im_end|>', '<|eot_id|>'],
        },
        (tok) => {
          if (this.cancelled) return;
          rawAccumulated += tok.token;
          params.onToken?.(stripHiddenChainOfThought(rawAccumulated));
        },
      );

      this.status = 'ready';
      if (this.cancelled) {
        return {
          ok: false,
          content: '',
          modelId: this.loadedModel.id,
          status: 'ready',
        };
      }
      const cleaned = stripHiddenChainOfThought(result.text || rawAccumulated);
      return {
        ok: true,
        content: cleaned,
        modelId: this.loadedModel.id,
        status: 'ready',
      };
    } catch (err) {
      this.status = 'error';
      return {
        ok: false,
        content: `Local inference interrupted: ${err instanceof Error ? err.message : 'Unknown error'}`,
        modelId: this.loadedModel?.id ?? null,
        status: 'error',
        recoveryAction: 'Try reloading the model or switching to a smaller quantized model.',
      };
    }
  }

  public async cancelGeneration(): Promise<void> {
    this.cancelled = true;
    if (this.context?.stopCompletion) {
      await this.context.stopCompletion();
    }
    if (this.status === 'generating') {
      this.status = 'ready';
    }
  }

  /**
   * Unloads model weights cleanly on memory pressure or app backgrounding.
   */
  public async unload(): Promise<void> {
    if (this.context) {
      try {
        await this.context.release();
      } catch {
        // Ignore release errors during cleanup
      }
      this.context = null;
    }
    this.loadedModel = null;
    this.status = 'model_not_loaded';
  }
}
