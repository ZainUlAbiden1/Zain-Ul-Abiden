import { QuotaPolicy } from '../../../../src/modules/chat/domain/policies/quota-policy';
import type { SubscriptionQuotaInfo } from '../../../../src/modules/chat/domain/types/quota.types';
import { UserQuota } from '../../../../src/modules/chat/domain/entities/user-quota';

describe('QuotaPolicy', () => {
  describe('checkQuota', () => {
    it('should allow when free messages available', () => {
      const quota = UserQuota.create('q1', { userId: 'u1', month: 1, year: 2026, freeMessagesUsed: 0 });
      const result = QuotaPolicy.checkQuota(quota, []);
      expect(result.allowed).toBe(true);
      expect(result.source).toBe('free');
    });

    it('should fall back to subscription when free quota exhausted', () => {
      const quota = UserQuota.create('q1', { userId: 'u1', month: 1, year: 2026, freeMessagesUsed: 3 });
      const subs: SubscriptionQuotaInfo[] = [{
        id: 'sub-1', tier: 'Basic', remainingMessages: 5, isActive: true, isUnlimited: false,
      }];
      const result = QuotaPolicy.checkQuota(quota, subs);
      expect(result.allowed).toBe(true);
      expect(result.source).toBe('subscription');
      expect(result.subscriptionId).toBe('sub-1');
    });

    it('should prefer unlimited subscription', () => {
      const quota = UserQuota.create('q1', { userId: 'u1', month: 1, year: 2026, freeMessagesUsed: 3 });
      const subs: SubscriptionQuotaInfo[] = [
        { id: 'sub-1', tier: 'Basic', remainingMessages: 5, isActive: true, isUnlimited: false },
        { id: 'sub-2', tier: 'Enterprise', remainingMessages: -1, isActive: true, isUnlimited: true },
      ];
      const result = QuotaPolicy.checkQuota(quota, subs);
      expect(result.subscriptionId).toBe('sub-2');
    });

    it('should deny when no quota and no active subscriptions', () => {
      const quota = UserQuota.create('q1', { userId: 'u1', month: 1, year: 2026, freeMessagesUsed: 3 });
      const result = QuotaPolicy.checkQuota(quota, []);
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('No active subscription');
    });

    it('should deny when subscriptions exist but all exhausted', () => {
      const quota = UserQuota.create('q1', { userId: 'u1', month: 1, year: 2026, freeMessagesUsed: 3 });
      const subs: SubscriptionQuotaInfo[] = [{
        id: 'sub-1', tier: 'Basic', remainingMessages: 0, isActive: true, isUnlimited: false,
      }];
      const result = QuotaPolicy.checkQuota(quota, subs);
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('exhausted');
    });

    it('should skip inactive subscriptions', () => {
      const quota = UserQuota.create('q1', { userId: 'u1', month: 1, year: 2026, freeMessagesUsed: 3 });
      const subs: SubscriptionQuotaInfo[] = [{
        id: 'sub-1', tier: 'Pro', remainingMessages: 50, isActive: false, isUnlimited: false,
      }];
      const result = QuotaPolicy.checkQuota(quota, subs);
      expect(result.allowed).toBe(false);
    });

    it('should select subscription with highest remaining messages', () => {
      const quota = UserQuota.create('q1', { userId: 'u1', month: 1, year: 2026, freeMessagesUsed: 3 });
      const subs: SubscriptionQuotaInfo[] = [
        { id: 'sub-1', tier: 'Basic', remainingMessages: 3, isActive: true, isUnlimited: false },
        { id: 'sub-2', tier: 'Pro', remainingMessages: 80, isActive: true, isUnlimited: false },
      ];
      const result = QuotaPolicy.checkQuota(quota, subs);
      expect(result.subscriptionId).toBe('sub-2');
    });

    it('should handle null quota (new user)', () => {
      const subs: SubscriptionQuotaInfo[] = [{
        id: 'sub-1', tier: 'Basic', remainingMessages: 10, isActive: true, isUnlimited: false,
      }];
      const result = QuotaPolicy.checkQuota(null, subs);
      expect(result.allowed).toBe(true);
      expect(result.source).toBe('subscription');
    });
  });

  describe('canAccessChat', () => {
    it('should allow user to access their own chat', () => {
      expect(QuotaPolicy.canAccessChat('u1', 'u1', 'user')).toBe(true);
    });

    it('should deny user access to other user chat', () => {
      expect(QuotaPolicy.canAccessChat('u1', 'u2', 'user')).toBe(false);
    });

    it('should allow admin to access any chat', () => {
      expect(QuotaPolicy.canAccessChat('admin1', 'u2', 'admin')).toBe(true);
    });
  });
});
