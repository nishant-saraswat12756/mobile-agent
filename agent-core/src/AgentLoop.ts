/**
 * AgentLoop.ts - Main Perceive-Think-Act loop
 */

import { EventEmitter } from 'events';
import {
  AgentConfig,
  DEFAULT_AGENT_CONFIG,
  PerceptionResult,
  ActionResult,
  Task,
  TaskStatus,
  AgentEvent,
  PerceiveModule,
  ActModule,
  SafetyModule,
  ModelModule,
} from './types';
import winston from 'winston';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ timestamp, level, message }) => {
      return `[${timestamp}] [${level}] AgentLoop: ${message}`;
    })
  ),
  transports: [new winston.transports.Console()],
});

export class AgentLoop extends EventEmitter {
  private config: AgentConfig;
  private perceive: PerceiveModule;
  private act: ActModule;
  private safety: SafetyModule;
  private model: ModelModule;
  private currentTask: Task | null = null;
  private isRunning = false;
  private shouldStop = false;

  constructor(
    perceive: PerceiveModule,
    act: ActModule,
    safety: SafetyModule,
    model: ModelModule,
    config?: Partial<AgentConfig>
  ) {
    super();
    this.perceive = perceive;
    this.act = act;
    this.safety = safety;
    this.model = model;
    this.config = { ...DEFAULT_AGENT_CONFIG, ...config };
  }

  async startTask(description: string): Promise<Task> {
    if (this.isRunning) {
      throw new Error('Agent already running a task. Stop current task first.');
    }

    if (!this.model.isConfigured()) {
      throw new Error('Model not configured. Configure model before starting task.');
    }

    const perceAvailable = await this.perceive.isAvailable();
    const actAvailable = await this.act.isAvailable();

    if (!perceAvailable || !actAvailable) {
      throw new Error(
        `Perceive or Act module not available. Perceive: ${perceAvailable}, Act: ${actAvailable}`
      );
    }

    this.shouldStop = false;
    this.isRunning = true;

    const task: Task = {
      id: `task_${Date.now()}`,
      description,
      status: TaskStatus.RUNNING,
      currentStep: 0,
      maxSteps: this.config.maxIterations,
      history: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    this.currentTask = task;
    this.emit(AgentEvent.TASK_STARTED, task);
    logger.info(`Task started: ${description} (id: ${task.id})`);

    try {
      await this.runLoop(task);
    } catch (error) {
      task.status = TaskStatus.FAILED;
      task.error = (error as Error).message;
      task.updatedAt = Date.now();
      this.emit(AgentEvent.TASK_FAILED, task, error);
      logger.error(`Task failed: ${task.description}, error: ${(error as Error).message}`);
    } finally {
      this.isRunning = false;
      this.currentTask = null;
    }

    return task;
  }

  stopTask(): void {
    logger.warn('Emergency stop requested');
    this.shouldStop = true;
    this.safety.emergencyStop();
  }

  private async runLoop(task: Task): Promise<void> {
    while (task.currentStep < task.maxSteps && !this.shouldStop && !this.safety.isStopped()) {
      task.currentStep++;
      task.updatedAt = Date.now();

      this.emit(AgentEvent.STEP_STARTED, task, task.currentStep);
      logger.info(`Step ${task.currentStep}/${task.maxSteps} for task: ${task.description}`);

      try {
        const perception = await this.perceive.capture();
        logger.debug(`Perceived: ${perception.screenshotBase64.length} chars base64, UI tree: ${perception.uiTree.length} chars`);

        const action = await this.model.generateAction(
          perception.screenshotBase64,
          task.description,
          perception.uiTree
        );
        logger.info(`Model decided action: ${action.action} - ${action.reason}`);

        const isSafe = await this.safety.verifyAction(action, perception);
        if (!isSafe) {
          logger.warn(`Action blocked by safety: ${action.action} - ${action.reason}`);
          task.history.push({
            action,
            success: false,
            error: 'Blocked by safety supervisor',
            timestamp: Date.now(),
            screenshotBefore: perception.screenshotBase64,
          });
          this.emit(AgentEvent.STEP_FAILED, task, action, 'Safety block');
          continue;
        }

        const actionResult = await this.act.execute(action);
        actionResult.screenshotBefore = perception.screenshotBase64;
        task.history.push(actionResult);

        this.emit(AgentEvent.ACTION_EXECUTED, task, action, actionResult);

        if (actionResult.success) {
          logger.info(`Action succeeded: ${action.action}`);
          this.emit(AgentEvent.STEP_COMPLETED, task, action, actionResult);
        } else {
          logger.warn(`Action failed: ${action.action}, error: ${actionResult.error}`);
          this.emit(AgentEvent.STEP_FAILED, task, action, actionResult.error);
        }

        if (this.config.verifyAfterAction && actionResult.success) {
          await this.verifyActionResult(task, perception, actionResult);
        }

        if (action.action === 'wait') {
          await this.sleep(this.config.delayBetweenActionsMs * 2);
        } else {
          await this.sleep(this.config.delayBetweenActionsMs);
        }
      } catch (error) {
        logger.error(`Error in step ${task.currentStep}: ${(error as Error).message}`);
        this.emit(AgentEvent.ERROR_OCCURRED, task, error);

        if (task.history.filter(h => !h.success).length >= 5) {
          logger.error('Too many consecutive failures, stopping task');
          task.status = TaskStatus.FAILED;
          task.error = 'Too many consecutive failures';
          break;
        }
      }
    }

    if (this.shouldStop || this.safety.isStopped()) {
      task.status = TaskStatus.FAILED;
      task.error = 'Task stopped by user or safety';
      this.emit(AgentEvent.TASK_FAILED, task, new Error(task.error!));
    } else if (task.currentStep >= task.maxSteps) {
      task.status = TaskStatus.FAILED;
      task.error = 'Max iterations reached';
      this.emit(AgentEvent.TASK_FAILED, task, new Error(task.error!));
    } else {
      task.status = TaskStatus.COMPLETED;
      task.result = 'Task completed successfully';
      this.emit(AgentEvent.TASK_COMPLETED, task);
    }

    task.updatedAt = Date.now();
    logger.info(`Task finished: ${task.description}, status: ${task.status}`);
  }

  private async verifyActionResult(task: Task, before: PerceptionResult, result: ActionResult): Promise<void> {
    try {
      const after = await this.perceive.capture();
      result.screenshotAfter = after.screenshotBase64;

      const similarity = this.calculateSimilarity(before.screenshotBase64, after.screenshotBase64);
      if (similarity > this.config.similarityThreshold) {
        logger.warn(`Action may not have worked - screen similarity: ${similarity.toFixed(2)}`);
        result.success = false;
        result.error = 'Screen did not change after action (possible failure)';
      }
    } catch (error) {
      logger.warn(`Verification failed: ${(error as Error).message}`);
    }
  }

  private calculateSimilarity(img1: string, img2: string): number {
    if (img1 === img2) return 1.0;
    if (img1.length === 0 || img2.length === 0) return 0.0;

    const len1 = img1.length;
    const len2 = img2.length;
    const minLen = Math.min(len1, len2);
    const maxLen = Math.max(len1, len2);
    return minLen / maxLen;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  getCurrentTask(): Task | null {
    return this.currentTask;
  }

  isAgentRunning(): boolean {
    return this.isRunning;
  }

  getTaskHistory(): ActionResult[] {
    return this.currentTask?.history ?? [];
  }
}

export default AgentLoop;