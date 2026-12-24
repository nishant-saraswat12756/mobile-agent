import { AgentActionSchema, ModelError } from '../model-adapters/src/ModelProvider';
import { OpenAIAdapter } from '../model-adapters/src/OpenAIAdapter';
import { AnthropicAdapter } from '../model-adapters/src/AnthropicAdapter';
import { GoogleAdapter } from '../model-adapters/src/GoogleAdapter';
import { LocalAdapter } from '../model-adapters/src/LocalAdapter';
import { modelRegistry } from '../model-adapters/src/ModelRegistry';

describe('ModelProvider Interface', () => {
  test('AgentActionSchema should validate valid actions', () => {
    const result = AgentActionSchema.safeParse({ action: 'tap', target: 'Submit', x: 100, y: 200, reason: 'Submit form' });
    expect(result.success).toBe(true);
  });

  test('AgentActionSchema should reject invalid actions', () => {
    const result = AgentActionSchema.safeParse({ action: 'invalid_action', reason: 'test' });
    expect(result.success).toBe(false);
  });

  test('ModelError should have correct properties', () => {
    const error = new ModelError('Test error', 'test-provider', { originalError: new Error('original'), retryable: true });
    expect(error.message).toBe('Test error');
    expect(error.provider).toBe('test-provider');
    expect(error.retryable).toBe(true);
    expect(error.originalError).toBeInstanceOf(Error);
  });
});

describe('Adapters', () => {
  test('OpenAIAdapter properties', () => {
    const adapter = new OpenAIAdapter();
    expect(adapter.name).toBe('openai-gpt4o');
    expect(adapter.supportsVision).toBe(true);
    expect(adapter.isConfigured()).toBe(false);
  });

  test('AnthropicAdapter properties', () => {
    const adapter = new AnthropicAdapter();
    expect(adapter.name).toBe('claude-3-sonnet');
    expect(adapter.supportsVision).toBe(true);
  });

  test('GoogleAdapter properties', () => {
    const adapter = new GoogleAdapter();
    expect(adapter.name).toBe('gemini-pro-vision');
    expect(adapter.supportsVision).toBe(true);
  });

  test('LocalAdapter properties', () => {
    const adapter = new LocalAdapter();
    expect(adapter.name).toBe('local-llama');
    expect(adapter.isConfigured()).toBe(false);
  });
});

describe('ModelRegistry', () => {
  test('should have default adapters registered', () => {
    expect(modelRegistry.has('openai-gpt4o')).toBe(true);
    expect(modelRegistry.has('claude-3-sonnet')).toBe(true);
    expect(modelRegistry.has('gemini-pro-vision')).toBe(true);
    expect(modelRegistry.has('local-llama')).toBe(true);
  });

  test('should get all adapters', () => {
    expect(modelRegistry.getAll().length).toBe(4);
  });
});