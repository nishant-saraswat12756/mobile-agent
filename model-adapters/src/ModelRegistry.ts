/**
 * ModelRegistry.ts
 * Registry to register and get model adapters by name.
 * Allows adding new models without changing agent core logic.
 */

import { ModelProvider, ModelOptions } from './ModelProvider';
import { OpenAIAdapter } from './OpenAIAdapter';
import { AnthropicAdapter } from './AnthropicAdapter';
import { GoogleAdapter } from './GoogleAdapter';
import { LocalAdapter } from './LocalAdapter';

export class ModelRegistry {
  private adapters = new Map<string, ModelProvider>();

  constructor() {
    this.register(new OpenAIAdapter());
    this.register(new AnthropicAdapter());
    this.register(new GoogleAdapter());
    this.register(new LocalAdapter());
  }

  register(adapter: ModelProvider): void {
    this.adapters.set(adapter.name, adapter);
    console.log(`[ModelRegistry] Registered adapter: ${adapter.name}`);
  }

  get(name: string): ModelProvider | undefined {
    return this.adapters.get(name);
  }

  getAll(): ModelProvider[] {
    return Array.from(this.adapters.values());
  }

  has(name: string): boolean {
    return this.adapters.has(name);
  }

  configure(name: string, apiKey: string, options?: ModelOptions): boolean {
    const adapter = this.get(name);
    if (!adapter) {
      console.warn(`[ModelRegistry] Adapter not found: ${name}`);
      return false;
    }
    adapter.configure(apiKey, options);
    return true;
  }

  getDefaultNames(): string[] {
    return ['openai-gpt4o', 'claude-3-sonnet', 'gemini-pro-vision', 'local-llama'];
  }
}

export const modelRegistry = new ModelRegistry();
export default modelRegistry;