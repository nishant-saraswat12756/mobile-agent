/**
 * Config UI module - Model selection, API keys, ADB settings, No-ADB/ADB toggle
 */

import { z } from 'zod';

export const AppConfigSchema = z.object({
  modelName: z.string().default('openai-gpt4o'),
  apiKey: z.string().min(1, 'API key required'),
  temperature: z.number().min(0).max(2).default(0.1),
  maxTokens: z.number().positive().default(1000),
  adbMode: z.boolean().default(false),
  adbHost: z.string().default('localhost'),
  adbPort: z.number().default(5037),
  adbDeviceIp: z.string().optional(),
  adbDevicePort: z.number().default(5555),
  maxActionsPerMinute: z.number().positive().default(60),
  maxIterationsPerTask: z.number().positive().default(50),
  language: z.enum(['en', 'hi', 'hinglish']).default('hinglish'),
  theme: z.enum(['light', 'dark', 'system']).default('system'),
});

export type AppConfig = z.infer<typeof AppConfigSchema>;

export const DEFAULT_APP_CONFIG: AppConfig = {
  modelName: 'openai-gpt4o',
  apiKey: '',
  temperature: 0.1,
  maxTokens: 1000,
  adbMode: false,
  adbHost: 'localhost',
  adbPort: 5037,
  adbDeviceIp: undefined,
  adbDevicePort: 5555,
  maxActionsPerMinute: 60,
  maxIterationsPerTask: 50,
  language: 'hinglish',
  theme: 'system',
};

export class ConfigManager {
  private config: AppConfig;

  constructor(initialConfig?: Partial<AppConfig>) {
    this.config = { ...DEFAULT_APP_CONFIG, ...initialConfig };
  }

  getConfig(): AppConfig {
    return { ...this.config };
  }

  updateConfig(updates: Partial<AppConfig>): void {
    const parsed = AppConfigSchema.parse({ ...this.config, ...updates });
    this.config = parsed;
  }

  getModelName(): string { return this.config.modelName; }
  getApiKey(): string { return this.config.apiKey; }
  isAdbMode(): boolean { return this.config.adbMode; }
  getAdbDeviceIp(): string | undefined { return this.config.adbDeviceIp; }
  getAdbDevicePort(): number { return this.config.adbDevicePort; }

  toJson(): string {
    return JSON.stringify(this.config, null, 2);
  }

  fromJson(json: string): void {
    const parsed = JSON.parse(json);
    const validated = AppConfigSchema.parse(parsed);
    this.config = validated;
  }

  isValid(): boolean {
    try {
      AppConfigSchema.parse(this.config);
      return true;
    } catch {
      return false;
    }
  }
}

export const configManager = new ConfigManager();
export default configManager;