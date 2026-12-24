import { SafetySupervisor, DEFAULT_SAFETY_CONFIG } from '../safety-supervisor/src/SafetySupervisor';

describe('SafetySupervisor', () => {
  let supervisor: SafetySupervisor;

  beforeEach(() => {
    supervisor = new SafetySupervisor();
  });

  test('should have default config', () => {
    expect(DEFAULT_SAFETY_CONFIG.maxActionsPerMinute).toBe(60);
    expect(DEFAULT_SAFETY_CONFIG.blockedPackages.length).toBeGreaterThan(0);
    expect(DEFAULT_SAFETY_CONFIG.emergencyStopEnabled).toBe(true);
  });

  test('should allow safe action', async () => {
    const result = await supervisor.verifyAction(
      { action: 'tap', target: 'Button', reason: 'Click submit', x: 100, y: 200 },
      { uiTree: 'com.calculator' }
    );
    expect(result.allowed).toBe(true);
  });

  test('should block blacklisted package', async () => {
    const result = await supervisor.verifyAction(
      { action: 'tap', target: 'Pay', reason: 'Payment', x: 100, y: 200 },
      { uiTree: 'com.google.android.apps.walletnfcrel' }
    );
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('Blacklisted app detected');
  });

  test('should emergency stop work', () => {
    supervisor.emergencyStop();
    expect(supervisor.isStopped()).toBe(true);
    supervisor.resetEmergencyStop();
    expect(supervisor.isStopped()).toBe(false);
  });

  test('should add and remove blocked packages', () => {
    supervisor.addBlockedPackage('com.test.app');
    expect(supervisor.isBlockedPackage('com.test.app')).toBe(true);
    supervisor.removeBlockedPackage('com.test.app');
    expect(supervisor.isBlockedPackage('com.test.app')).toBe(false);
  });
});