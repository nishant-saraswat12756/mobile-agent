import { AdbClient, AdbClientConfig, DEFAULT_ADB_CLIENT_CONFIG } from '../adb-bridge/src/AdbClient';

describe('AdbClient', () => {
  let client: AdbClient;

  beforeEach(() => {
    client = new AdbClient({ host: 'localhost', port: 5037, autoConnect: false, reconnectInterval: 1000, maxReconnectAttempts: 3, keepaliveInterval: 5000 });
  });

  afterEach(async () => {
    await client.shutdown();
  });

  test('should initialize with default config', () => {
    expect(DEFAULT_ADB_CLIENT_CONFIG.host).toBe('localhost');
    expect(DEFAULT_ADB_CLIENT_CONFIG.port).toBe(5037);
    expect(DEFAULT_ADB_CLIENT_CONFIG.autoConnect).toBe(true);
    expect(DEFAULT_ADB_CLIENT_CONFIG.reconnectInterval).toBe(5000);
  });

  test('should have connection status method', () => {
    const status = client.getConnectionStatus();
    expect(status).toHaveProperty('connected');
    expect(status).toHaveProperty('deviceId');
    expect(status).toHaveProperty('isConnecting');
  });

  test('should have key codes defined', () => {
    expect(AdbClient.KeyCode.BACK).toBe(4);
    expect(AdbClient.KeyCode.HOME).toBe(3);
    expect(AdbClient.KeyCode.ENTER).toBe(66);
  });
});

describe('AdbClientConfig', () => {
  test('should create custom config', () => {
    const config: AdbClientConfig = { host: '192.168.1.100', port: 5038, autoConnect: false, reconnectInterval: 3000, maxReconnectAttempts: 5, keepaliveInterval: 15000 };
    expect(config.host).toBe('192.168.1.100');
    expect(config.port).toBe(5038);
  });
});