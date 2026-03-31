import type { ISubscriptionRepository } from '../repositories/subscription-repository.interface';
import type { SubscriptionTier, BillingCycle } from '../entities/subscription';

export interface CreateSubscriptionInput {
  userId: string;
  tier: SubscriptionTier;
  billingCycle: BillingCycle;
  autoRenew: boolean;
}

export interface SubscriptionServiceDeps {
  subscriptionRepo: ISubscriptionRepository;
}

export interface BillingServiceDeps {
  subscriptionRepo: ISubscriptionRepository;
}
