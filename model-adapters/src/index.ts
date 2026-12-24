/**
 * Model Adapters - Main export file
 */

export { ModelProvider, AgentAction, ModelOptions, ModelError, AgentActionSchema } from './ModelProvider';
export type { AgentAction as AgentActionType, ModelOptions as ModelOptionsType } from './ModelProvider';
export { OpenAIAdapter } from './OpenAIAdapter';
export { AnthropicAdapter } from './AnthropicAdapter';
export { GoogleAdapter } from './GoogleAdapter';
export { LocalAdapter } from './LocalAdapter';
export { ModelRegistry, modelRegistry } from './ModelRegistry';