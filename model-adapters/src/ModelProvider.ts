/**
 * ModelProvider.ts
 *
 * Core interface that all LLM model adapters implement for the Mobile Agent system.
 * This allows the agent to work with any model provider (OpenAI, Anthropic, Google, Grok, Local, etc.)
 * without changing the agent core logic.
 */

import { z } from 'zod';

export const AgentActionSchema = z.object({
  action: z.enum([
    'tap',
    'type',
    'swipe',
    'back',
    'home',
    'wait',
    'openApp',
  ]),
  target: z.string().optional(),
  text: z.string().optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  x2: z.number().optional(),
  y2: z.number().optional(),
  reason: z.string(),
});

export type AgentAction = z.infer<typeof AgentActionSchema>;

export const ModelOptionsSchema = z.object({
  temperature: z.number().min(0).max(2).optional().default(0.1),
  maxTokens: z.number().positive().optional().default(1000),
  topP: z.number().min(0).max(1).optional().default(1),
  systemPrompt: z.string().optional(),
  timeoutMs: z.number().positive().optional().default(30000),
});

export type ModelOptions = z.infer<typeof ModelOptionsSchema>;

export interface ModelProvider {
  readonly name: string;
  readonly displayName: string;
  readonly supportsVision: boolean;
  readonly supportsToolCalling: boolean;
  configure(apiKey: string, options?: ModelOptions): void;
  generateAction(
    screenshotBase64: string,
    task: string,
    uiTree: string
  ): Promise<AgentAction>;
  isConfigured(): boolean;
  healthCheck(): Promise<boolean>;
}

export class ModelError extends Error {
  readonly provider: string;
  readonly originalError?: Error;
  readonly retryable: boolean;

  constructor(
    message: string,
    provider: string,
    options?: { originalError?: Error; retryable?: boolean }
  ) {
    super(message);
    this.name = 'ModelError';
    this.provider = provider;
    this.originalError = options?.originalError;
    this.retryable = options?.retryable ?? false;

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, ModelError);
    }
  }
}