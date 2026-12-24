/**
 * OpenAIAdapter.ts
 * OpenAI GPT-4o adapter for Mobile Agent system.
 */

import { OpenAI } from 'openai';
import { ModelProvider, AgentAction, ModelOptions, ModelError, AgentActionSchema } from './ModelProvider';
import { z } from 'zod';

export class OpenAIAdapter implements ModelProvider {
  readonly name = 'openai-gpt4o';
  readonly displayName = 'OpenAI GPT-4o';
  readonly supportsVision = true;
  readonly supportsToolCalling = true;

  private client: OpenAI | null = null;
  private options: ModelOptions = {};
  private apiKey: string | null = null;

  configure(apiKey: string, options?: ModelOptions): void {
    this.apiKey = apiKey;
    this.options = { ...options };
    this.client = new OpenAI({ apiKey: apiKey, ...(options?.timeoutMs ? { timeout: options.timeoutMs } : {}) });
  }

  isConfigured(): boolean {
    return this.client !== null && this.apiKey !== null;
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
      throw new ModelError('OpenAI client not configured. Call configure() first.', 'openai-gpt4o');
    }

    const systemPrompt = `You are a mobile automation agent. You see the screen of an Android phone and decide what action to take next.

Available actions:
- tap: Click a button or element. Provide "target" (element text) or "x"/"y" coordinates.
- type: Type text into an input field. Provide "target" (field text) and "inputText" (text to type).
- swipe: Swipe from one point to another. Provide "x1", "y1", "x2", "y2".
- back: Press system back button.
- home: Press system home button.
- openApp: Open an app. Provide "packageName".
- wait: Wait for screen to load. No parameters needed.

Current task: ${task}

UI Tree (accessibility nodes):
${uiTree}

Respond with ONLY a valid JSON object matching this schema:
{
  "action": "tap|type|swipe|back|home|openApp|wait",
  "target": "element text or resource-id (optional)",
  "inputText": "text to type (for type action)",
  "x": 100,
  "y": 200,
  "x2": 300,
  "y2": 400,
  "packageName": "com.whatsapp",
  "reason": "why this action is being taken"
}

Do not include markdown code blocks. Just raw JSON.`;

    try {
      const response = await this.client.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Decide the next action for this task.' },
              {
                type: 'image_url',
                image_url: { url: `data:image/jpeg;base64,${screenshotBase64}`, detail: 'high' },
              },
            ],
          },
        ],
        temperature: this.options.temperature ?? 0.1,
        max_tokens: this.options.maxTokens ?? 1000,
        response_format: { type: 'json_object' },
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new ModelError('Empty response from OpenAI', 'openai-gpt4o', { retryable: true });
      }

      const parsed = JSON.parse(content);
      return AgentActionSchema.parse(parsed);
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new ModelError(`Invalid action format from OpenAI: ${error.message}`, 'openai-gpt4o', { originalError: error as Error, retryable: false });
      }
      if (error instanceof ModelError) throw error;
      throw new ModelError(`OpenAI API error: ${(error as Error).message}`, 'openai-gpt4o', { originalError: error as Error, retryable: true });
    }
  }
}

export default OpenAIAdapter;