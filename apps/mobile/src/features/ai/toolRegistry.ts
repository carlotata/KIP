import type { AIToolName } from '@kip/shared-types';
import { aiToolArgsSchemas } from '@kip/validation';

export type AIToolHandlers = {
  [K in AIToolName]: (args: unknown) => Promise<Record<string, unknown>>;
};

export interface AIToolExecutionResult {
  tool: AIToolName;
  ok: boolean;
  data?: Record<string, unknown>;
  error?: string;
}

/**
 * Strips any hidden chain-of-thought tags (<think>...</think>) so raw reasoning
 * is NEVER exposed to end users.
 */
export function stripHiddenChainOfThought(rawOutput: string): string {
  return rawOutput
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    // Also strip unclosed <think> / <reasoning> tags when generation hits maxTokens mid-thought
    .replace(/<think>[\s\S]*$/gi, '')
    .replace(/<reasoning>[\s\S]*$/gi, '')
    .trim();
}

/**
 * Narrowly scoped, Zod-validated AI tool executor.
 * Enforces strict allowlist: no raw SQL, no filesystem paths, no arbitrary network calls,
 * no secrets, and only current-user authorized local data.
 */
export class KipAIToolRegistry {
  private readonly handlers: AIToolHandlers;

  constructor(handlers: AIToolHandlers) {
    this.handlers = handlers;
  }

  public getAllowedTools(): AIToolName[] {
    return Object.keys(aiToolArgsSchemas) as AIToolName[];
  }

  public async execute(toolName: string, rawArgs: unknown): Promise<AIToolExecutionResult> {
    if (!(toolName in aiToolArgsSchemas)) {
      return {
        tool: toolName as AIToolName,
        ok: false,
        error: `Tool "${toolName}" is not permitted by KIP AI security policy.`,
      };
    }

    const validTool = toolName as AIToolName;
    const schema = aiToolArgsSchemas[validTool];
    const parsed = schema.safeParse(rawArgs ?? {});

    if (!parsed.success) {
      return {
        tool: validTool,
        ok: false,
        error: `Invalid tool arguments: ${parsed.error.issues.map((i) => i.message).join('; ')}`,
      };
    }

    try {
      const data = await this.handlers[validTool](parsed.data);
      return { tool: validTool, ok: true, data };
    } catch (err) {
      return {
        tool: validTool,
        ok: false,
        error: err instanceof Error ? err.message : 'Tool execution failed',
      };
    }
  }
}
