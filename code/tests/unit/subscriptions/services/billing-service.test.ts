import { BillingService } from '../../../../src/modules/subscriptions/domain/services/billing-service';
import { Subscription } from '../../../../src/modules/subscriptions/domain/entities/subscription';

describe('BillingService', () => {
  const mockRepo = {
    save: jest.fn(),
    update: jest.fn(),
    findById: jest.fn(),
    findByUserId: jest.fn(),
    findActiveByUserId: jest.fn(),
    deductMessageAtomic: jest.fn(),
    findDueForRenewal: jest.fn(),
  };

  let billingService: BillingService;

  beforeEach(() => {
    jest.clearAllMocks();
    billingService = new BillingService({ subscriptionRepo: mockRepo });
  });

  it('should process renewals when none are due', async () => {
    mockRepo.findDueForRenewal.mockResolvedValue([]);
    const result = await billingService.processRenewals();
    expect(result.renewed).toBe(0);
    expect(result.failed).toBe(0);
  });

  it('should renew subscription on successful payment', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.5); // > 0.2, so success

    const sub = Subscription.create('sub-1', {
      userId: 'u1', tier: 'Basic', billingCycle: 'Monthly',
      maxMessages: 10, remainingMessages: 0, price: 9.99,
      startDate: new Date('2026-01-01'), endDate: new Date('2026-02-01'),
      renewalDate: new Date('2026-02-01'), autoRenew: true, status: 'active',
    });
    mockRepo.findDueForRenewal.mockResolvedValue([sub]);
    mockRepo.save.mockResolvedValue(sub);
    mockRepo.update.mockResolvedValue(sub);

    const result = await billingService.processRenewals();
    expect(result.renewed).toBe(1);
    expect(result.failed).toBe(0);
    expect(mockRepo.save).toHaveBeenCalled(); // new subscription created
    expect(mockRepo.update).toHaveBeenCalled(); // old deactivated

    jest.restoreAllMocks();
  });

  it('should deactivate subscription on payment failure', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.1); // <= 0.2, so failure

    const sub = Subscription.create('sub-1', {
      userId: 'u1', tier: 'Basic', billingCycle: 'Monthly',
      maxMessages: 10, remainingMessages: 0, price: 9.99,
      startDate: new Date('2026-01-01'), endDate: new Date('2026-02-01'),
      renewalDate: new Date('2026-02-01'), autoRenew: true, status: 'active',
    });
    mockRepo.findDueForRenewal.mockResolvedValue([sub]);
    mockRepo.update.mockResolvedValue(sub);

    const result = await billingService.processRenewals();
    expect(result.renewed).toBe(0);
    expect(result.failed).toBe(1);
    expect(mockRepo.save).not.toHaveBeenCalled();

    jest.restoreAllMocks();
  });
});
