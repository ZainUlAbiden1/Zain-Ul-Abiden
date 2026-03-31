import { SubscriptionPolicy } from '../../../../src/modules/subscriptions/domain/policies/subscription-policy';
import { Subscription } from '../../../../src/modules/subscriptions/domain/entities/subscription';

describe('SubscriptionPolicy', () => {
  const createSub = (userId: string) =>
    Subscription.create('sub-1', {
      userId, tier: 'Basic', billingCycle: 'Monthly',
      maxMessages: 10, remainingMessages: 10, price: 9.99,
      startDate: new Date(), endDate: new Date('2030-01-01'),
      renewalDate: new Date('2030-01-01'), autoRenew: true, status: 'active',
    });

  describe('canAccess', () => {
    it('should allow owner access', () => {
      expect(SubscriptionPolicy.canAccess('u1', 'u1', 'user')).toBe(true);
    });
    it('should deny non-owner access', () => {
      expect(SubscriptionPolicy.canAccess('u1', 'u2', 'user')).toBe(false);
    });
    it('should allow admin access to any subscription', () => {
      expect(SubscriptionPolicy.canAccess('admin1', 'u2', 'admin')).toBe(true);
    });
  });

  describe('canCancel', () => {
    it('should allow owner to cancel active subscription', () => {
      const sub = createSub('u1');
      expect(SubscriptionPolicy.canCancel('u1', sub, 'user')).toBe(true);
    });
    it('should deny non-owner cancellation', () => {
      const sub = createSub('u1');
      expect(SubscriptionPolicy.canCancel('u2', sub, 'user')).toBe(false);
    });
    it('should deny cancellation of inactive subscription', () => {
      const sub = createSub('u1');
      sub.deactivate();
      expect(SubscriptionPolicy.canCancel('u1', sub, 'user')).toBe(false);
    });
    it('should allow admin to cancel any subscription', () => {
      const sub = createSub('u1');
      expect(SubscriptionPolicy.canCancel('admin1', sub, 'admin')).toBe(true);
    });
  });

  describe('canCreate', () => {
    it('should allow valid tiers', () => {
      expect(SubscriptionPolicy.canCreate('Basic')).toBe(true);
      expect(SubscriptionPolicy.canCreate('Pro')).toBe(true);
      expect(SubscriptionPolicy.canCreate('Enterprise')).toBe(true);
    });
    it('should reject invalid tier', () => {
      expect(SubscriptionPolicy.canCreate('Free' as any)).toBe(false);
    });
  });
});
