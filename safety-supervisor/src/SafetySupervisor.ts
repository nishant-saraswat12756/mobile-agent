/**
 * SafetySupervisor.ts - Safety layer for Mobile Agent
 */

import { AgentAction } from '../model-adapters/src/ModelProvider';
import winston from 'winston';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ timestamp, level, message }) => {
      return `[${timestamp}] [${level}] SafetySupervisor: ${message}`;
    })
  ),
  transports: [new winston.transports.Console()],
});

export interface SafetyConfig {
  maxActionsPerMinute: number;
  maxIterationsPerTask: number;
  blockedPackages: string[];
  blockedActions: string[];
  enableAuditLog: boolean;
  emergencyStopEnabled: boolean;
}

export const DEFAULT_SAFETY_CONFIG: SafetyConfig = {
  maxActionsPerMinute: 60,
  maxIterationsPerTask: 50,
  blockedPackages: [
    'com.google.android.apps.walletnfcrel',
    'com.phonepe.app',
    'com.paytm.android',
    'com.amazon.mpay',
    'com.whatsapp',
    'com.android.settings',
    'com.android.packageinstaller',
  ],
  blockedActions: [
    'system_settings',
    'app_install',
    'app_uninstall',
    'device_admin',
    'root_access',
  ],
  enableAuditLog: true,
  emergencyStopEnabled: true,
};

export interface SafetyCheckResult {
  allowed: boolean;
  reason?: string;
}

export interface AuditLogEntry {
  timestamp: number;
  action: AgentAction;
  allowed: boolean;
  reason?: string;
  packageName?: string;
}

export class SafetySupervisor {
  private config: SafetyConfig;
  private isStopped = false;
  private actionTimestamps: number[] = [];
  private auditLog: AuditLogEntry[] = [];

  constructor(config?: Partial<SafetyConfig>) {
    this.config = { ...DEFAULT_SAFETY_CONFIG, ...config };
  }

  async verifyAction(action: AgentAction, perception: { uiTree?: string }): Promise<SafetyCheckResult> {
    if (this.isStopped) {
      return { allowed: false, reason: 'Emergency stop is active' };
    }

    if (!this.checkRateLimit()) {
      return { allowed: false, reason: 'Rate limit exceeded (max actions per minute)' };
    }

    if (perception && this.isBlacklistedPackage(perception)) {
      return { allowed: false, reason: 'Blacklisted app detected' };
    }

    if (this.isBlockedAction(action)) {
      return { allowed: false, reason: 'Blocked action type' };
    }

    if (this.config.enableAuditLog) {
      this.auditLog.push({
        timestamp: Date.now(),
        action,
        allowed: true,
        packageName: perception?.uiTree?.includes('packageName') ? 'unknown' : undefined,
      });
    }

    this.actionTimestamps.push(Date.now());
    return { allowed: true };
  }

  isBlacklistedPackage(perception: { uiTree?: string }): boolean {
    const uiTree = (perception.uiTree || '').toLowerCase();
    return this.config.blockedPackages.some((pkg) => uiTree.includes(pkg.toLowerCase()));
  }

  isBlockedAction(action: AgentAction): boolean {
    return this.config.blockedActions.some((blocked) =>
      action.reason.toLowerCase().includes(blocked.toLowerCase())
    );
  }

  emergencyStop(): void {
    logger.warn('EMERGENCY STOP activated');
    this.isStopped = true;
  }

  isStopped(): boolean {
    return this.isStopped;
  }

  resetEmergencyStop(): void {
    logger.info('Emergency stop reset');
    this.isStopped = false;
  }

  private checkRateLimit(): boolean {
    const now = Date.now();
    const oneMinuteAgo = now - 60 * 1000;
    this.actionTimestamps = this.actionTimestamps.filter((ts) => ts > oneMinuteAgo);
    return this.actionTimestamps.length < this.config.maxActionsPerMinute;
  }

  getAuditLog(limit: number = 100): AuditLogEntry[] {
    return this.auditLog.slice(-limit);
  }

  clearAuditLog(): void {
    this.auditLog = [];
    logger.info('Audit log cleared');
  }

  isBlockedPackage(packageName: string): boolean {
    return this.config.blockedPackages.includes(packageName);
  }

  addBlockedPackage(packageName: string): void {
    if (!this.config.blockedPackages.includes(packageName)) {
      this.config.blockedPackages.push(packageName);
      logger.info(`Added to blocklist: ${packageName}`);
    }
  }

  removeBlockedPackage(packageName: string): void {
    this.config.blockedPackages = this.config.blockedPackages.filter(
      (pkg) => pkg !== packageName
    );
    logger.info(`Removed from blocklist: ${packageName}`);
  }
}

export default SafetySupervisor;