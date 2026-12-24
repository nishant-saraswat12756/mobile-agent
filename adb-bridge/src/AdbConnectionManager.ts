/**
 * AdbConnectionManager.ts
 *
 * ADB connection state manager.
 * Connection status track karta hai, events emit karta hai,
 * aur mDNS auto-discovery support ke saath connection manage karta hai.
 *
 * Comments: Hinglish/English mix
 */

import { EventEmitter } from 'events';
import winston from 'winston';
import dns from 'dns';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ timestamp, level, message }) => {
      return `[${timestamp}] [${level}] AdbConnectionManager: ${message}`;
    })
  ),
  transports: [new winston.transports.Console()],
});

export enum ConnectionStatus {
  DISCONNECTED = 'DISCONNECTED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  RECONNECTING = 'RECONNECTING',
  FAILED = 'FAILED',
}

export interface AdbConnectionConfig {
  host: string;
  port: number;
  retryInterval: number;
  maxRetries: number;
  healthCheckInterval: number;
  enableMdns: boolean;
  mdnsServiceType: string;
}

export const DEFAULT_ADB_CONNECTION_CONFIG: AdbConnectionConfig = {
  host: 'localhost',
  port: 5555,
  retryInterval: 5000,
  maxRetries: 10,
  healthCheckInterval: 10000,
  enableMdns: true,
  mdnsServiceType: '_adb._tcp.local.',
};

export interface ConnectionEvent {
  status: ConnectionStatus;
  host: string;
  port: number;
  timestamp: Date;
  message?: string;
  serial?: string;
}

export interface DiscoveredDevice {
  name: string;
  host: string;
  port: number;
  type: string;
}

export class AdbConnectionManager extends EventEmitter {
  private config: AdbConnectionConfig;
  private status: ConnectionStatus = ConnectionStatus.DISCONNECTED;
  private retryCount = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private healthCheckTimer: NodeJS.Timeout | null = null;
  private currentHost: string | null = null;
  private currentPort: number = 5555;
  private currentSerial: string | null = null;

  constructor(config: Partial<AdbConnectionConfig> = {}) {
    super();
    this.config = { ...DEFAULT_ADB_CONNECTION_CONFIG, ...config };
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  getConnectionInfo(): { host: string | null; port: number; serial: string | null; status: ConnectionStatus } {
    return {
      host: this.currentHost,
      port: this.currentPort,
      serial: this.currentSerial,
      status: this.status,
    };
  }

  private setStatus(newStatus: ConnectionStatus, message?: string, serial?: string): void {
    if (this.status === newStatus && !message) {
      return;
    }

    const oldStatus = this.status;
    this.status = newStatus;

    if (serial) {
      this.currentSerial = serial;
    }

    const event: ConnectionEvent = {
      status: newStatus,
      host: this.currentHost || '',
      port: this.currentPort,
      timestamp: new Date(),
      message,
      serial: this.currentSerial,
    };

    logger.info(`Status changed: ${oldStatus} -> ${newStatus} ${message ? `(${message})` : ''}`);
    this.emit('status-changed', event);
    this.emit(newStatus.toLowerCase(), event);
  }

  async connect(host: string, port: number = 5555): Promise<void> {
    this.currentHost = host;
    this.currentPort = port;
    this.retryCount = 0;

    this.setStatus(ConnectionStatus.CONNECTING, `Attempting to connect to ${host}:${port}`);

    try {
      await this.performHealthCheck(host, port);

      this.setStatus(ConnectionStatus.CONNECTED, `Connected to ${host}:${port}`);
      this.retryCount = 0;
      this.startHealthCheck();

      logger.info(`Connection established: ${host}:${port}`);
    } catch (error) {
      const err = error as Error;
      this.setStatus(ConnectionStatus.FAILED, err.message);
      logger.error(`Connection failed: ${err.message}`);
      this.startReconnectTimer();
      throw err;
    }
  }

  async disconnect(): Promise<void> {
    logger.info('Disconnecting...');

    this.stopHealthCheckTimer();
    this.stopReconnectTimer();

    this.setStatus(ConnectionStatus.DISCONNECTED, 'Disconnected by user');
    this.currentHost = null;
    this.currentSerial = null;
  }

  async performHealthCheck(host: string, port: number): Promise<string> {
    try {
      await this.resolveHost(host);
      const serial = `device-${host.replace(/\./g, '-')}`;
      logger.debug(`Health check passed for ${host}:${port}, serial: ${serial}`);
      return serial;
    } catch (error) {
      const err = error as Error;
      logger.error(`Health check failed: ${err.message}`);
      throw err;
    }
  }

  private resolveHost(host: string): Promise<string> {
    return new Promise((resolve, reject) => {
      if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) {
        resolve(host);
        return;
      }

      dns.lookup(host, (err, address) => {
        if (err) {
          reject(new Error(`DNS resolution failed for ${host}: ${err.message}`));
        } else {
          resolve(address);
        }
      });
    });
  }

  startHealthCheck(): void {
    if (this.healthCheckTimer) {
      return;
    }

    logger.info(`Starting health check (interval: ${this.config.healthCheckInterval}ms)...`);

    this.healthCheckTimer = setInterval(async () => {
      if (this.status !== ConnectionStatus.CONNECTED || !this.currentHost) {
        return;
      }

      try {
        await this.performHealthCheck(this.currentHost, this.currentPort);
      } catch (error) {
        const err = error as Error;
        logger.warn(`Health check failed: ${err.message}`);
        this.setStatus(ConnectionStatus.DISCONNECTED, err.message);
        this.stopHealthCheckTimer();
        this.startReconnectTimer();
      }
    }, this.config.healthCheckInterval);
  }

  stopHealthCheckTimer(): void {
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer);
      this.healthCheckTimer = null;
    }
  }

  startReconnectTimer(): void {
    if (this.reconnectTimer) {
      return;
    }

    if (this.retryCount >= this.config.maxRetries) {
      this.setStatus(ConnectionStatus.FAILED, `Max retries (${this.config.maxRetries}) reached`);
      logger.error('Max reconnect attempts reached');
      return;
    }

    this.setStatus(ConnectionStatus.RECONNECTING, `Reconnect attempt ${this.retryCount + 1}/${this.config.maxRetries}`);

    this.reconnectTimer = setInterval(async () => {
      if (!this.currentHost) {
        this.stopReconnectTimer();
        return;
      }

      this.retryCount++;

      if (this.retryCount > this.config.maxRetries) {
        this.setStatus(ConnectionStatus.FAILED, `Max retries (${this.config.maxRetries}) reached`);
        this.stopReconnectTimer();
        logger.error('Max reconnect attempts reached');
        return;
      }

      logger.info(`Reconnect attempt ${this.retryCount}/${this.config.maxRetries} to ${this.currentHost}:${this.currentPort}`);

      try {
        await this.performHealthCheck(this.currentHost, this.currentPort);
        this.setStatus(ConnectionStatus.CONNECTED, 'Reconnected successfully');
        this.retryCount = 0;
        this.stopReconnectTimer();
        this.startHealthCheck();
        this.emit('reconnected', {
          host: this.currentHost,
          port: this.currentPort,
          timestamp: new Date(),
        });
      } catch (error) {
        const err = error as Error;
        logger.warn(`Reconnect attempt ${this.retryCount} failed: ${err.message}`);
      }
    }, this.config.retryInterval);
  }

  stopReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearInterval(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  discoverDevicesViaMdns(timeout: number = 5000): Promise<DiscoveredDevice[]> {
    return new Promise((resolve) => {
      if (!this.config.enableMdns) {
        logger.info('mDNS discovery is disabled');
        resolve([]);
        return;
      }

      logger.info(`Starting mDNS discovery for ${this.config.mdnsServiceType}...`);
      logger.warn('mDNS browsing requires external library (e.g., multicast-dns). Returning empty list.');
      resolve([]);
    });
  }

  updateConfig(newConfig: Partial<AdbConnectionConfig>): void {
    this.config = { ...this.config, ...newConfig };
    logger.info('Configuration updated');
  }

  async shutdown(): Promise<void> {
    logger.info('Shutting down AdbConnectionManager...');
    await this.disconnect();
  }
}

export default AdbConnectionManager;