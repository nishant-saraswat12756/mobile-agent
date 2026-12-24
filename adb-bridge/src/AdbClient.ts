/**
 * AdbClient.ts
 *
 * ADB client wrapper around adbkit library.
 * Provides methods to connect to Android device via ADB,
 * execute shell commands (tap, text, swipe, keyevent),
 * capture screen via screencap, and setup reverse tunnels.
 *
 * Comments: Hinglish/English mix
 */

import { Client as AdbKitClient, Device } from 'adbkit';
import { EventEmitter } from 'events';
import winston from 'winston';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ timestamp, level, message }) => {
      return `[${timestamp}] [${level}] AdbClient: ${message}`;
    })
  ),
  transports: [new winston.transports.Console()],
});

export enum AdbInputEvent {
  TAP = 'tap',
  TEXT = 'text',
  SWIPE = 'swipe',
  KEYEVENT = 'keyevent',
}

export interface AdbDeviceInfo {
  id: string;
  type: string;
  model?: string;
}

export interface AdbClientConfig {
  host: string;
  port: number;
  autoConnect: boolean;
  reconnectInterval: number;
  maxReconnectAttempts: number;
  keepaliveInterval: number;
}

export const DEFAULT_ADB_CLIENT_CONFIG: AdbClientConfig = {
  host: 'localhost',
  port: 5037,
  autoConnect: true,
  reconnectInterval: 5000,
  maxReconnectAttempts: 10,
  keepaliveInterval: 30000,
};

export interface ShellCommandResult {
  success: boolean;
  output: string;
  error?: string;
  exitCode?: number;
}

export interface ScreenCaptureResult {
  success: boolean;
  data?: Buffer;
  error?: string;
}

export class AdbClient extends EventEmitter {
  private client: AdbKitClient | null = null;
  private config: AdbClientConfig;
  private connectedDevice: Device | null = null;
  private deviceId: string | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private keepaliveTimer: NodeJS.Timeout | null = null;
  private isConnecting = false;
  private isShuttingDown = false;

  constructor(config: Partial<AdbClientConfig> = {}) {
    super();
    this.config = { ...DEFAULT_ADB_CLIENT_CONFIG, ...config };
  }

  async initialize(): Promise<void> {
    logger.info('Initializing AdbClient...');
    try {
      this.client = new AdbKitClient({
        host: this.config.host,
        port: this.config.port,
      });

      this.client.on('error', (err: Error) => {
        logger.error(`AdbKit client error: ${err.message}`);
        this.emit('error', err);
      });

      if (this.config.autoConnect) {
        await this.connect();
      }

      logger.info('AdbClient initialized successfully');
      this.emit('initialized');
    } catch (error) {
      const err = error as Error;
      logger.error(`Failed to initialize AdbClient: ${err.message}`);
      this.emit('error', err);
      throw err;
    }
  }

  async connect(): Promise<void> {
    if (this.isConnecting || this.connectedDevice) {
      logger.warn('Already connecting or connected');
      return;
    }

    if (!this.client) {
      throw new Error('AdbClient not initialized. Call initialize() first.');
    }

    this.isConnecting = true;
    logger.info('Connecting to ADB server...');

    try {
      const devices = await this.client.listDevices();
      logger.info(`Found ${devices.length} device(s)`);

      if (devices.length === 0) {
        throw new Error('No ADB devices found. Make sure device is connected and USB debugging/Wi-Fi debugging is enabled.');
      }

      this.connectedDevice = devices[0];
      this.deviceId = this.connectedDevice.id;
      this.reconnectAttempts = 0;

      logger.info(`Connected to device: ${this.deviceId}`);
      this.isConnecting = false;
      this.emit('connected', this.connectedDevice);

      this.startKeepalive();
    } catch (error) {
      const err = error as Error;
      this.isConnecting = false;
      logger.error(`Connection failed: ${err.message}`);
      this.emit('connection-error', err);
      throw err;
    }
  }

  async enableTcpip(port: number = 5555): Promise<void> {
    if (!this.connectedDevice) {
      throw new Error('No device connected. Connect first.');
    }

    logger.info(`Enabling tcpip mode on port ${port}...`);

    try {
      await (this.connectedDevice as any).tcpip(port);
      logger.info(`tcpip mode enabled on port ${port}`);
      this.emit('tcpip-enabled', port);
    } catch (error) {
      const err = error as Error;
      logger.error(`Failed to enable tcpip: ${err.message}`);
      this.emit('tcpip-error', err);
      throw err;
    }
  }

  async connectViaWiFi(ip: string, port: number = 5555): Promise<void> {
    if (!this.client) {
      throw new Error('AdbClient not initialized. Call initialize() first.');
    }

    logger.info(`Connecting to device via Wi-Fi: ${ip}:${port}...`);

    try {
      await this.enableTcpip(port);
      await this.client.connect(`${ip}:${port}`);

      const devices = await this.client.listDevices();
      const wifiDevice = devices.find(d => d.id.startsWith(ip));

      if (wifiDevice) {
        this.connectedDevice = wifiDevice;
        this.deviceId = wifiDevice.id;
        this.reconnectAttempts = 0;
        logger.info(`Wi-Fi connected to device: ${this.deviceId}`);
        this.emit('connected', wifiDevice);
        this.startKeepalive();
      } else {
        throw new Error(`Device ${ip}:${port} not found after connection attempt`);
      }
    } catch (error) {
      const err = error as Error;
      logger.error(`Wi-Fi connection failed: ${err.message}`);
      this.emit('connection-error', err);
      throw err;
    }
  }

  async disconnect(): Promise<void> {
    logger.info('Disconnecting from device...');
    this.stopKeepalive();
    this.stopReconnectTimer();

    if (this.connectedDevice) {
      this.connectedDevice = null;
      this.deviceId = null;
      this.emit('disconnected');
      logger.info('Disconnected successfully');
    }

    if (this.client) {
      this.client.destroy();
      this.client = null;
    }
  }

  async shutdown(): Promise<void> {
    logger.info('Shutting down AdbClient...');
    this.isShuttingDown = true;
    await this.disconnect();
  }

  async shell(command: string): Promise<ShellCommandResult> {
    if (!this.connectedDevice || !this.deviceId) {
      return { success: false, output: '', error: 'No device connected' };
    }

    try {
      logger.debug(`Executing shell command: ${command}`);
      const stream = await this.connectedDevice.shell(command);
      const output = await this.readStreamToString(stream);
      stream.close();

      return { success: true, output: output.trim(), exitCode: 0 };
    } catch (error) {
      const err = error as Error;
      logger.error(`Shell command failed: ${command}, error: ${err.message}`);
      return { success: false, output: '', error: err.message };
    }
  }

  async tap(x: number, y: number): Promise<ShellCommandResult> {
    logger.info(`Tapping at (${x}, ${y})`);
    return this.shell(`input tap ${x} ${y}`);
  }

  async typeText(text: string): Promise<ShellCommandResult> {
    const escapedText = text.replace(/'/g, "\\'").replace(/"/g, '\\"');
    logger.info(`Typing text: "${escapedText.substring(0, 50)}..."`);
    return this.shell(`input text '${escapedText}'`);
  }

  async swipe(x1: number, y1: number, x2: number, y2: number, durationMs: number = 500): Promise<ShellCommandResult> {
    logger.info(`Swiping from (${x1},${y1}) to (${x2},${y2}) over ${durationMs}ms`);
    return this.shell(`input swipe ${x1} ${y1} ${x2} ${y2} ${durationMs}`);
  }

  async keyevent(keycode: number): Promise<ShellCommandResult> {
    logger.info(`Sending keyevent: ${keycode}`);
    return this.shell(`input keyevent ${keycode}`);
  }

  public static readonly KeyCode = {
    BACK: 4,
    HOME: 3,
    MENU: 1,
    VOLUME_UP: 24,
    VOLUME_DOWN: 25,
    POWER: 26,
    ENTER: 66,
    DELETE: 112,
  };

  async captureScreen(): Promise<ScreenCaptureResult> {
    if (!this.connectedDevice || !this.deviceId) {
      return { success: false, error: 'No device connected' };
    }

    try {
      logger.info('Capturing screen via screencap...');
      const stream = await this.connectedDevice.shell('screencap -p');
      const chunks: Buffer[] = [];

      for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }

      stream.close();
      const imageData = Buffer.concat(chunks);

      if (imageData.length === 0) {
        throw new Error('Empty screen capture data');
      }

      logger.info(`Screen captured successfully: ${imageData.length} bytes`);
      return { success: true, data: imageData };
    } catch (error) {
      const err = error as Error;
      logger.error(`Screen capture failed: ${err.message}`);
      return { success: false, error: err.message };
    }
  }

  async reverse(devicePort: number, hostPort: number): Promise<void> {
    if (!this.client) {
      throw new Error('AdbClient not initialized.');
    }

    logger.info(`Setting up reverse tunnel: device:${devicePort} -> host:${hostPort}`);

    try {
      if (typeof (this.client as any).reverse === 'function') {
        await (this.client as any).reverse(devicePort, hostPort);
      } else {
        await this.shell(`reverse tcp:${devicePort} tcp:${hostPort}`);
      }

      logger.info(`Reverse tunnel established: ${devicePort} -> ${hostPort}`);
      this.emit('reverse-tunnel-established', devicePort, hostPort);
    } catch (error) {
      const err = error as Error;
      logger.error(`Reverse tunnel failed: ${err.message}`);
      this.emit('reverse-tunnel-error', err);
      throw err;
    }
  }

  async reverseRemove(devicePort: number): Promise<void> {
    if (!this.client) {
      throw new Error('AdbClient not initialized.');
    }

    try {
      if (typeof (this.client as any).reverseRemove === 'function') {
        await (this.client as any).reverseRemove(devicePort);
      } else {
        await this.shell(`reverse --remove tcp:${devicePort}`);
      }

      logger.info(`Reverse tunnel removed: ${devicePort}`);
      this.emit('reverse-tunnel-removed', devicePort);
    } catch (error) {
      const err = error as Error;
      logger.error(`Failed to remove reverse tunnel: ${err.message}`);
      throw err;
    }
  }

  startAutoReconnect(): void {
    if (this.reconnectTimer) {
      return;
    }

    logger.info('Starting auto-reconnect loop (interval: 5s)...');

    this.reconnectTimer = setInterval(async () => {
      if (this.isShuttingDown || this.connectedDevice) {
        return;
      }

      if (this.reconnectAttempts >= this.config.maxReconnectAttempts) {
        logger.error(`Max reconnect attempts (${this.config.maxReconnectAttempts}) reached. Stopping auto-reconnect.`);
        this.stopReconnectTimer();
        this.emit('reconnect-failed');
        return;
      }

      this.reconnectAttempts++;
      logger.info(`Auto-reconnect attempt ${this.reconnectAttempts}/${this.config.maxReconnectAttempts}...`);

      try {
        this.emit('reconnecting');
        await this.connect();
        logger.info('Auto-reconnect successful');
        this.emit('reconnected');
      } catch (error) {
        const err = error as Error;
        logger.warn(`Auto-reconnect attempt ${this.reconnectAttempts} failed: ${err.message}`);
      }
    }, this.config.reconnectInterval);
  }

  stopReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearInterval(this.reconnectTimer);
      this.reconnectTimer = null;
      logger.info('Auto-reconnect loop stopped');
    }
  }

  startKeepalive(intervalMs: number = this.config.keepaliveInterval): void {
    if (this.keepaliveTimer) {
      return;
    }

    logger.info(`Starting keepalive (interval: ${intervalMs}ms)...`);

    this.keepaliveTimer = setInterval(async () => {
      if (!this.connectedDevice || this.isShuttingDown) {
        return;
      }

      try {
        const result = await this.shell('echo alive');
        if (!result.success) {
          logger.warn('Keepalive failed, device may be disconnected');
          this.emit('keepalive-failed');
          this.connectedDevice = null;
          this.deviceId = null;
          this.emit('disconnected');
          this.startAutoReconnect();
        }
      } catch (error) {
        const err = error as Error;
        logger.warn(`Keepalive error: ${err.message}`);
        this.emit('keepalive-error', err);
      }
    }, intervalMs);
  }

  stopKeepalive(): void {
    if (this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
      logger.info('Keepalive stopped');
    }
  }

  getConnectionStatus(): { connected: boolean; deviceId: string | null; isConnecting: boolean } {
    return {
      connected: !!this.connectedDevice,
      deviceId: this.deviceId,
      isConnecting: this.isConnecting,
    };
  }

  private async readStreamToString(stream: any): Promise<string> {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks).toString('utf-8');
  }

  async listDevices(): Promise<AdbDeviceInfo[]> {
    if (!this.client) {
      throw new Error('AdbClient not initialized.');
    }

    try {
      const devices = await this.client.listDevices();
      return devices.map(d => ({ id: d.id, type: d.type }));
    } catch (error) {
      const err = error as Error;
      logger.error(`Failed to list devices: ${err.message}`);
      throw err;
    }
  }

  getConnectedDevice(): Device | null {
    return this.connectedDevice;
  }

  getDeviceId(): string | null {
    return this.deviceId;
  }
}

export default AdbClient;