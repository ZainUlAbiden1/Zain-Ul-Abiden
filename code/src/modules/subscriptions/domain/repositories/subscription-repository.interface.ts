import { Subscription } from '../entities/subscription';

export interface ISubscriptionRepository {
  save(subscription: Subscription): Promise<Subscription>;
  update(subscription: Subscription): Promise<Subscription>;
  findById(id: string): Promise<Subscription | null>;
  findByUserId(userId: string): Promise<Subscription[]>;
  findActiveByUserId(userId: string): Promise<Subscription[]>;
  deductMessageAtomic(subscriptionId: string): Promise<void>;
  findDueForRenewal(): Promise<Subscription[]>;
}
