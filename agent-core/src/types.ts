/**
 * types.ts - Agent core types
 */

import { AgentAction } from '../model-adapters/src/ModelProvider';

export interface PerceptionResult {
  screenshotBase64: string;
  uiTree: string;
  timestamp: number;
  screenWidth: number;
  screenHeight: number;
}

export interface ActionResult {
  action: AgentAction;
  success: boolean;
  error?: string;
  timestamp: number;
  screenshotBefore?: string;
  screenshotAfter?: string;
}

export enum TaskStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  PAUSED = 'paused',
}

export interface Task {
  id: string;
  description: string;
  status: TaskStatus;
  currentStep: number;
  maxSteps: number;
  history: ActionResult[];
  result?: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AgentConfig {
  maxIterations: number;
  delayBetweenActionsMs: number;
  verifyAfterAction: boolean;
  similarityThreshold: number;
  enableLogging: boolean;
}

export const DEFAULT_AGENT_CONFIG: AgentConfig = {
  maxIterations: 50,
  delayBetweenActionsMs: 1000,
  verifyAfterAction: true,
  similarityThreshold: 0.95,
  enableLogging: true,
};

export enum AgentEvent {
  TASK_STARTED = 'task-started',
  TASK_COMPLETED = 'task-completed',
  TASK_FAILED = 'task-failed',
  STEP_STARTED = 'step-started',
  STEP_COMPLETED = 'step-completed',
  STEP_FAILED = 'step-failed',
  ACTION_EXECUTED = 'action-executed',
  ERROR_OCCURRED = 'error-occurred',
}

export interface PerceiveModule {
  capture(): Promise<PerceptionResult>;
  isAvailable(): Promise<boolean>;
}

export interface ActModule {
  execute(action: AgentAction): Promise<ActionResult>;
  isAvailable(): Promise<boolean>;
}

export interface SafetyModule {
  verifyAction(action: AgentAction, perception: PerceptionResult): Promise<boolean>;
  isBlacklisted(packageName: string): boolean;
  emergencyStop(): void;
  isStopped(): boolean;
}

export interface ModelModule {
  generateAction(screenshotBase64: string, task: string, uiTree: string): Promise<AgentAction>;
  isConfigured(): boolean;
}