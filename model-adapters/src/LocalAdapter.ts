/**
 * LocalAdapter.ts
 * Local/Llama adapter for Mobile Agent system.
 * OpenAI-compatible API (ollama, vLLM, etc.).
 */

import { OpenAI } from 'openai';
import { ModelProvider, AgentAction, ModelOptions, ModelError, AgentActionSchema } from './ModelProvider';
import { z } from 'zod';

export class LocalAdapter implements ModelProvider {
  readonly name = 'local-llama';
  readonly displayName = 'Local Model (Ollama/vLLM)';
  readonly supportsVision = true;
  readonly supportsToolCalling = false;

  private client: OpenAI | null = null;
  private options: ModelOptions = {};
  private apiKey: string | null = null;
  private baseUrl: string | null = null;

  configure(apiKey: string, options?: ModelOptions): void {
    this.apiKey = apiKey;
    this.options = { ...options };
    this.baseUrl = (options as any)?.baseUrl ?? 'http://localhost:11434/v1';
    this.client = new OpenAI({
      apiKey: apiKey || 'ollama',
      baseURL: this.baseUrl,
      ...(options?.timeoutMs ? { timeout: options.timeoutMs } : {}),
    });
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  async healthCheck(): Promise<boolean> {
    if (!this.client) return false;
    try {
      await this.client.models.list();
      return true;
    } catch {
      return false;
    }
  }

  async generateAction(screenshotBase64: string, task: string, uiTree: string): Promise<AgentAction> {
    if (!this.client) {
      throw new ModelError('Local model client not configured. Call configure() first.', 'local-llama');
    }

    const systemPrompt = `You are a mobile automation agent. You see the screen of an Android phone and decide what action to take next.

Available actions:
- tap: Click a button or element. Provide "target" (element text) or "x"/"y" coordinates.
- type: Type text into an input field. Provide "target" (field text) and "inputText" (text to type).
- swipe: Swipe from one point to another. Provide "x1", "y1", "x2", "y2".
- back: Press system back button.
- home: Press system home button.
- openApp: Open an app. Provide "packageName".
- wait: Wait for screen to load.

Current task: ${task}

UI Tree:
${uiTree}

Respond with ONLY valid JSON:
{
  "action": "tap|type|swipe|back|home|openApp|wait",
  "target": "...",
  "inputText": "...",
  "x": 100,
  "y": 200,
  "x2": 300,
  "y2": 400,
  "packageName": "...",
  "reason": "..."
}

No markdown, raw JSON only.`;

    try {
      const response = await this.client.chat.completions.create({
        model: 'local-model',
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Decide the next action for this task.' },
              { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${screenshotBase64}` } },
            ],
          },
        ],
        temperature: this.options.temperature ?? 0.1,
        max_tokens: this.options.maxTokens ?? 1000,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new ModelError('Empty response from local model', 'local-llama', { retryable: true });
      }

      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new ModelError('No JSON found in local model response', 'local-llama', { retryable: true });
      }

      const parsed = JSON.parse(jsonMatch[0]);
      return AgentActionSchema.parse(parsed);
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new ModelError(`Invalid action format from local model: ${error.message}`, 'local-llama', { originalError: error as Error, retryable: false });
      }
      if (error instanceof ModelError) throw error;
      throw new ModelError(`Local model error: ${(error as Error).message}`, 'local-llama', { originalError: error as Error, retryable: true });
    }
  }
}

export default LocalAdapter;