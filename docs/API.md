# API Reference

## ModelProvider Interface

```typescript
interface ModelProvider {
  readonly name: string;
  readonly displayName: string;
  readonly supportsVision: boolean;
  readonly supportsToolCalling: boolean;
  configure(apiKey: string, options?: ModelOptions): void;
  generateAction(screenshotBase64: string, task: string, uiTree: string): Promise<AgentAction>;
  isConfigured(): boolean;
  healthCheck(): Promise<boolean>;
}
```

## AgentAction Type

```typescript
type AgentAction = {
  action: 'tap' | 'type' | 'swipe' | 'back' | 'home' | 'openApp' | 'wait';
  target?: string;
  text?: string;
  x?: number;
  y?: number;
  x2?: number;
  y2?: number;
  reason: string;
};
```

## AgentLoop Class

```typescript
class AgentLoop extends EventEmitter {
  constructor(perceive: PerceiveModule, act: ActModule, safety: SafetyModule, model: ModelModule, config?: AgentConfig)
  async startTask(description: string): Promise<Task>
  stopTask(): void
  getCurrentTask(): Task | null
  isAgentRunning(): boolean
  getTaskHistory(): ActionResult[]
}
```

## SafetySupervisor Class

```typescript
class SafetySupervisor {
  constructor(config?: SafetyConfig)
  async verifyAction(action: AgentAction, perception: PerceptionResult): Promise<SafetyCheckResult>
  isBlacklistedPackage(perception: PerceptionResult): boolean
  isBlockedAction(action: AgentAction): boolean
  emergencyStop(): void
  isStopped(): boolean
  resetEmergencyStop(): void
  getAuditLog(limit?: number): AuditLogEntry[]
  addBlockedPackage(packageName: string): void
  removeBlockedPackage(packageName: string): void
}
```

## AdbClient Class

```typescript
class AdbClient extends EventEmitter {
  constructor(config?: Partial<AdbClientConfig>)
  async initialize(): Promise<void>
  async connect(): Promise<void>
  async enableTcpip(port?: number): Promise<void>
  async connectViaWiFi(ip: string, port?: number): Promise<void>
  async disconnect(): Promise<void>
  async shell(command: string): Promise<ShellCommandResult>
  async tap(x: number, y: number): Promise<ShellCommandResult>
  async typeText(text: string): Promise<ShellCommandResult>
  async swipe(x1: number, y1: number, x2: number, y2: number, durationMs?: number): Promise<ShellCommandResult>
  async keyevent(keycode: number): Promise<ShellCommandResult>
  async captureScreen(): Promise<ScreenCaptureResult>
  async reverse(devicePort: number, hostPort: number): Promise<void>
  startAutoReconnect(): void
  stopReconnectTimer(): void
  startKeepalive(intervalMs?: number): void
  stopKeepalive(): void
  getConnectionStatus(): { connected: boolean; deviceId: string | null; isConnecting: boolean }
}
```

## ConfigManager

```typescript
class ConfigManager {
  constructor(initialConfig?: Partial<AppConfig>)
  getConfig(): AppConfig
  updateConfig(updates: Partial<AppConfig>): void
  isValid(): boolean
  toJson(): string
  fromJson(json: string): void
}
```