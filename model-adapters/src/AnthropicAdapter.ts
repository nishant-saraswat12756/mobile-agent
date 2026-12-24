/**
 * AnthropicAdapter.ts
 * Claude adapter for Mobile Agent system.
 */

import { Anthropic } from '@anthropic-ai/sdk';
import { ModelProvider, AgentAction, ModelOptions, ModelError, AgentActionSchema } from './ModelProvider';
import { z } from 'zod';

export class AnthropicAdapter implements ModelProvider {
  readonly name = 'claude-3-sonnet';
  readonly displayName = 'Anthropic Claude 3 Sonnet';
  readonly supportsVision = true;
  readonly supportsToolCalling = true;

  private client: Anthropic | null = null;
  private options: ModelOptions = {};
  private apiKey: string | null = null;

  configure(apiKey: string, options?: ModelOptions): void {
    this.apiKey = apiKey;
    this.options = { ...options };
    this.client = new Anthropic({ apiKey: apiKey, ...(options?.timeoutMs ? { timeout: options.timeoutMs } : {}) });
  }

  isConfigured(): boolean {
    return this.client !== null && this.apiKey !== null;
  }

  async healthCheck(): Promise<boolean> {
    if (!this.client) return false;
    try {
      await this.client.messages.create({
        model: 'claude-3-haiku-20240307',
        max_tokens: 10,
        messages: [{ role: 'user', content: 'ping' }],
      });
      return true;
    } catch {
      return false;
    }
  }

  async generateAction(screenshotBase64: string, task: string, uiTree: string): Promise<AgentAction> {
    if (!this.client) {
      throw new ModelError('Anthropic client not configured. Call configure() first.', 'claude-3-sonnet');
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

No markdown, no explanation. Raw JSON only.`;

    try {
      const response = await this.client.messages.create({
        model: 'claude-3-sonnet-20240229',
        max_tokens: this.options.maxTokens ?? 1000,
        temperature: this.options.temperature ?? 0.1,
        system: systemPrompt,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Decide the next action for this task.' },
              {
                type: 'image',
                source: { type: 'base64', media_type: 'image/jpeg', data: screenshotBase64 },
              },
            ],
          },
        ],
      });

      const contentBlock = response.content[0];
      if (contentBlock.type !== 'text') {
        throw new ModelError('Unexpected content type from Claude', 'claude-3-sonnet', { retryable: true });
      }

      const content = contentBlock.text;
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new ModelError('No JSON found in Claude response', 'claude-3-sonnet', { retryable: true });
      }

      const parsed = JSON.parse(jsonMatch[0]);
      return AgentActionSchema.parse(parsed);
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new ModelError(`Invalid action format from Claude: ${error.message}`, 'claude-3-sonnet', { originalError: error as Error, retryable: false });
      }
      if (error instanceof ModelError) throw error;
      throw new ModelError(`Claude API error: ${(error as Error).message}`, 'claude-3-sonnet', { originalError: error as Error, retryable: true });
    }
  }
}

export default AnthropicAdapter;