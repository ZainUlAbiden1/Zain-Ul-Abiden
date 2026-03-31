import { Subscription } from '../../../../src/modules/subscriptions/domain/entities/subscription';

describe('Subscription', () => {
  const createBasicSub = () =>
    Subscription.create('sub-1', {
      userId: 'u1',
      tier: 'Basic',
      billingCycle: 'Monthly',
      maxMessages: 10,
      remainingMessages: 10,
      price: 9.99,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2026-02-01'),
      renewalDate: new Date('2026-02-01'),
      autoRenew: true,
      status: 'active',
    });

  it('should create a valid subscription', () => {
    const sub = createBasicSub();
    expect(sub.id).toBe('sub-1');
    expect(sub.tier).toBe('Basic');
    expect(sub.isActive).toBe(true);
    expect(sub.isUnlimited).toBe(false);
    expect(sub.maxMessages).toBe(10);
  });

  it('should deduct messages correctly', () => {
    const sub = createBasicSub();
    sub.deductMessage();
    expect(sub.remainingMessages).toBe(9);
  });

  it('should throw when deducting from inactive subscription', () => {
    const sub = Subscription.create('sub-1', {
      userId: 'u1', tier: 'Basic', billingCycle: 'Monthly',
      maxMessages: 10, remainingMessages: 10, price: 9.99,
      startDate: new Date(), endDate: new Date(), renewalDate: new Date(),
      autoRenew: true, status: 'inactive',
    });
    expect(() => sub.deductMessage()).toThrow('Cannot deduct from inactive subscription');
  });

  it('should throw when no remaining messages', () => {
    const sub = Subscription.create('sub-1', {
      userId: 'u1', tier: 'Basic', billingCycle: 'Monthly',
      maxMessages: 10, remainingMessages: 0, price: 9.99,
      startDate: new Date(), endDate: new Date(), renewalDate: new Date(),
      autoRenew: true, status: 'active',
    });
    expect(() => sub.deductMessage()).toThrow('No remaining messages');
  });

  it('should not deduct from unlimited (Enterprise) subscription', () => {
    const sub = Subscription.create('sub-1', {
      userId: 'u1', tier: 'Enterprise', billingCycle: 'Monthly',
      maxMessages: -1, remainingMessages: -1, price: 99.99,
      startDate: new Date(), endDate: new Date('2030-01-01'), renewalDate: new Date('2030-01-01'),
      autoRenew: true, status: 'active',
    });
    expect(sub.isUnlimited).toBe(true);
    sub.deductMessage(); // should not throw
    expect(sub.remainingMessages).toBe(-1); // unchanged
  });

  it('should cancel subscription (disable autoRenew)', () => {
    const sub = createBasicSub();
    sub.cancel();
    expect(sub.autoRenew).toBe(false);
    expect(sub.isActive).toBe(true); // still active until endDate
  });

  it('should deactivate subscription', () => {
    const sub = createBasicSub();
    sub.deactivate();
    expect(sub.status).toBe('inactive');
    expect(sub.autoRenew).toBe(false);
  });

  it('should renew subscription creating a new period', () => {
    const sub = createBasicSub();
    const renewed = sub.renew();
    expect(renewed.id).not.toBe(sub.id);
    expect(renewed.tier).toBe('Basic');
    expect(renewed.status).toBe('active');
    expect(renewed.remainingMessages).toBe(10);
    expect(renewed.startDate.getTime()).toBe(sub.endDate.getTime());
  });

  it('should throw when renewing with autoRenew disabled', () => {
    const sub = createBasicSub();
    sub.cancel();
    expect(() => sub.renew()).toThrow('Auto-renew is disabled');
  });

  it('should return correct tier configs', () => {
    expect(Subscription.getTierConfig('Basic')).toEqual({ maxMessages: 10, monthlyPrice: 9.99 });
    expect(Subscription.getTierConfig('Pro')).toEqual({ maxMessages: 100, monthlyPrice: 29.99 });
    expect(Subscription.getTierConfig('Enterprise')).toEqual({ maxMessages: -1, monthlyPrice: 99.99 });
  });
});
