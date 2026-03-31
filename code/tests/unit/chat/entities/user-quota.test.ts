import { UserQuota } from '../../../../src/modules/chat/domain/entities/user-quota';

describe('UserQuota', () => {
  it('should create quota with 0 used messages', () => {
    const quota = UserQuota.create('q1', { userId: 'u1', month: 1, year: 2026, freeMessagesUsed: 0 });
    expect(quota.hasFreeMessages).toBe(true);
    expect(quota.remainingFreeMessages).toBe(3);
  });

  it('should allow consuming free messages up to limit', () => {
    const quota = UserQuota.create('q1', { userId: 'u1', month: 1, year: 2026, freeMessagesUsed: 0 });
    quota.consumeFreeMessage();
    expect(quota.freeMessagesUsed).toBe(1);
    expect(quota.remainingFreeMessages).toBe(2);
    quota.consumeFreeMessage();
    quota.consumeFreeMessage();
    expect(quota.hasFreeMessages).toBe(false);
    expect(quota.remainingFreeMessages).toBe(0);
  });

  it('should throw when exceeding free message limit', () => {
    const quota = UserQuota.create('q1', { userId: 'u1', month: 1, year: 2026, freeMessagesUsed: 3 });
    expect(quota.hasFreeMessages).toBe(false);
    expect(() => quota.consumeFreeMessage()).toThrow('No free messages remaining');
  });

  it('should have correct FREE_MESSAGES_PER_MONTH constant', () => {
    expect(UserQuota.FREE_MESSAGES_PER_MONTH).toBe(3);
  });

  it('should report correct remaining when partially used', () => {
    const quota = UserQuota.create('q1', { userId: 'u1', month: 3, year: 2026, freeMessagesUsed: 2 });
    expect(quota.remainingFreeMessages).toBe(1);
    expect(quota.hasFreeMessages).toBe(true);
  });
});
