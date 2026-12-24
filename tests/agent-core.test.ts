import { AgentLoop } from '../agent-core/src/AgentLoop';
import {
  DEFAULT_AGENT_CONFIG,
  PerceiveModule,
  ActModule,
  SafetyModule,
  ModelModule,
  PerceptionResult,
  ActionResult,
  AgentAction,
} from '../agent-core/src/types';

class MockPerceiveModule implements PerceiveModule {
  async capture(): Promise<PerceptionResult> {
    return { screenshotBase64: 'fake_base64', uiTree: 'com.test.app', timestamp: Date.now(), screenWidth: 1080, screenHeight: 2400 };
  }
  async isAvailable(): Promise<boolean> { return true; }
}

class MockActModule implements ActModule {
  async execute(action: AgentAction): Promise<ActionResult> {
    return { action, success: true, timestamp: Date.now() };
  }
  async isAvailable(): Promise<boolean> { return true; }
}

class MockSafetyModule implements SafetyModule {
  async verifyAction(action: AgentAction, perception: PerceptionResult): Promise<boolean> { return true; }
  isBlacklisted(packageName: string): boolean { return false; }
  emergencyStop(): void { /* noop */ }
  isStopped(): boolean { return false; }
}

class MockModelModule implements ModelModule {
  async generateAction(screenshotBase64: string, task: string, uiTree: string): Promise<AgentAction> {
    return { action: 'wait', reason: 'Test wait', x: 0, y: 0 };
  }
  isConfigured(): boolean { return true; }
}

describe('AgentLoop', () => {
  test('should have correct default config', () => {
    expect(DEFAULT_AGENT_CONFIG.maxIterations).toBe(50);
    expect(DEFAULT_AGENT_CONFIG.delayBetweenActionsMs).toBe(1000);
    expect(DEFAULT_AGENT_CONFIG.verifyAfterAction).toBe(true);
  });

  test('should initialize with modules', () => {
    const loop = new AgentLoop(new MockPerceiveModule(), new MockActModule(), new MockSafetyModule(), new MockModelModule());
    expect(loop.isAgentRunning()).toBe(false);
    expect(loop.getCurrentTask()).toBe(null);
  });

  test('should throw error if model not configured', async () => {
    const unconfiguredModel = { isConfigured: () => false } as any;
    const loop = new AgentLoop(new MockPerceiveModule(), new MockActModule(), new MockSafetyModule(), unconfiguredModel);
    await expect(loop.startTask('Test task')).rejects.toThrow('Model not configured');
  });

  test('should throw error if perceive module not available', async () => {
    const unavailablePerceive = { isAvailable: async () => false } as any;
    const loop = new AgentLoop(unavailablePerceive, new MockActModule(), new MockSafetyModule(), new MockModelModule());
    await expect(loop.startTask('Test task')).rejects.toThrow('Perceive or Act module not available');
  });
});