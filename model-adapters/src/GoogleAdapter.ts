/**
 * GoogleAdapter.ts
 * Gemini adapter for Mobile Agent system.
 */

import { GoogleGenerativeAI, GenerativeModel, GenerationConfig } from '@google/generative-ai';
import { ModelProvider, AgentAction, ModelOptions, ModelError, AgentActionSchema } from './ModelProvider';
import { z } from 'zod';

export class GoogleAdapter implements ModelProvider {
  readonly name = 'gemini-pro-vision';
  readonly displayName = 'Google Gemini Pro Vision';
  readonly supportsVision = true;
  readonly supportsToolCalling = false;

  private client: GoogleGenerativeAI | null = null;
  private model: GenerativeModel | null = null;
  private options: ModelOptions = {};
  private apiKey: string | null = null;

  configure(apiKey: string, options?: ModelOptions): void {
    this.apiKey = apiKey;
    this.options = { ...options };
    this.client = new GoogleGenerativeAI({ apiKey: apiKey });
    this.model = this.client.getGenerativeModel({
      model: 'gemini-1.5-pro',
      generationConfig: {
        temperature: options?.temperature ?? 0.1,
        maxOutputTokens: options?.maxTokens ?? 1000,
        topP: options?.topP ?? 1,
      } as GenerationConfig,
    });
  }

  isConfigured(): boolean {
    return this.model !== null && this.apiKey !== null;
  }

  async healthCheck(): Promise<boolean> {
    if (!this.model) return false;
    try {
      await this.model.generateContent('ping');
      return true;
    } catch {
      return false;
    }
  }

  async generateAction(screenshotBase64: string, task: string, uiTree: string): Promise<AgentAction> {
    if (!this.model) {
      throw new ModelError('Gemini model not configured. Call configure() first.', 'gemini-pro-vision');
    }

    const prompt = `You are a mobile automation agent. You see the screen of an Android phone and decide what action to take next.

Available actions:
- tap: Click a button or element. Provide "target" (element text) or "x"/"y" coordinates.
- type: Type text into an input field. Provide "target" (field text) and "inputText" (text to type).
- swipe: Swipe from one point to another. Provide "x1", "y1", "x2", "y2".
- back: Press system back button.
- home: Press system home button.
- openApp: Open an app. Provide "packageName".
- wait: Wait for screen to load.

Current task: ${task}

UI Tree (accessibility nodes):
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
      const result = await this.model.generateContent([
        prompt,
        { inlineData: { data: screenshotBase64, mimeType: 'image/jpeg' } },
      ]);

      const content = result.response.text();
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new ModelError('No JSON found in Gemini response', 'gemini-pro-vision', { retryable: true });
      }

      const parsed = JSON.parse(jsonMatch[0]);
      return AgentActionSchema.parse(parsed);
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new ModelError(`Invalid action format from Gemini: ${error.message}`, 'gemini-pro-vision', { originalError: error as Error, retryable: false });
      }
      if (error instanceof ModelError) throw error;
      throw new ModelError(`Gemini API error: ${(error as Error).message}`, 'gemini-pro-vision', { originalError: error as Error, retryable: true });
    }
  }
}

export default GoogleAdapter;