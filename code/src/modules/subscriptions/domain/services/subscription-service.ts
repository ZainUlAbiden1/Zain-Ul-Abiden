import crypto from 'crypto';
import { Subscription } from '../entities/subscription';
import type { SubscriptionTier, BillingCycle } from '../entities/subscription';
import { SubscriptionPolicy } from '../policies/subscription-policy';
import type { CreateSubscriptionInput, SubscriptionServiceDeps } from '../types/subscription.types';
import { logger } from '../../../../shared/infrastructure/logging/logger';

const log = logger.child({ service: 'SubscriptionService' });

export class SubscriptionService {
  constructor(private readonly deps: SubscriptionServiceDeps) {}

  /**
   * Creates a new subscription for a user.
   *
   * @param subscriptionInput - The subscription creation parameters
   * @returns The newly created subscription
   */
  async createSubscription(subscriptionInput: CreateSubscriptionInput): Promise<Subscription> {
    log.info('Creating subscription', {
      userId: subscriptionInput.userId,
      tier: subscriptionInput.tier,
    });

    try {
      if (!SubscriptionPolicy.canCreate(subscriptionInput.tier)) {
        throw new InvalidSubscriptionError(`Invalid tier: ${subscriptionInput.tier}`);
      }

      const tierConfig = Subscription.getTierConfig(subscriptionInput.tier);
      const now = new Date();
      const endDate = new Date(now);

      if (subscriptionInput.billingCycle === 'Monthly') {
        endDate.setMonth(endDate.getMonth() + 1);
      } else {
        endDate.setFullYear(endDate.getFullYear() + 1);
      }

      const subscriptionPrice = subscriptionInput.billingCycle === 'Yearly'
        ? tierConfig.monthlyPrice * 12 * 0.8 // 20% yearly discount
        : tierConfig.monthlyPrice;

      const subscription = Subscription.create(crypto.randomUUID(), {
        userId: subscriptionInput.userId,
        tier: subscriptionInput.tier,
        billingCycle: subscriptionInput.billingCycle,
        maxMessages: tierConfig.maxMessages,
        remainingMessages: tierConfig.maxMessages === -1 ? -1 : tierConfig.maxMessages,
        price: Math.round(subscriptionPrice * 100) / 100,
        startDate: now,
        endDate,
        renewalDate: endDate,
        autoRenew: subscriptionInput.autoRenew,
        status: 'active',
      });

      return this.deps.subscriptionRepo.save(subscription);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to create subscription', {
        userId: subscriptionInput.userId,
        error: errorMessage,
      });
      throw error;
    }
  }

  /**
   * Cancels a subscription with access control checks.
   *
   * @param subscriptionId - The ID of the subscription to cancel
   * @param requestingUserId - The ID of the user requesting cancellation
   * @param requestingUserRole - The role of the requesting user
   * @returns The cancelled subscription
   */
  async cancelSubscription(
    subscriptionId: string,
    requestingUserId: string,
    requestingUserRole: string,
  ): Promise<Subscription> {
    log.info('Cancelling subscription', { subscriptionId, requestingUserId });

    try {
      const subscription = await this.deps.subscriptionRepo.findById(subscriptionId);
      if (!subscription) {
        throw new SubscriptionNotFoundError('Subscription not found');
      }

      if (!SubscriptionPolicy.canCancel(requestingUserId, subscription, requestingUserRole)) {
        throw new SubscriptionAccessDeniedError('Cannot cancel this subscription');
      }

      subscription.cancel();
      return this.deps.subscriptionRepo.update(subscription);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to cancel subscription', { subscriptionId, error: errorMessage });
      throw error;
    }
  }

  /**
   * Retrieves a subscription by ID with access control.
   *
   * @param subscriptionId - The ID of the subscription to retrieve
   * @param requestingUserId - The ID of the user requesting the subscription
   * @param requestingUserRole - The role of the requesting user
   * @returns The requested subscription
   */
  async getSubscription(
    subscriptionId: string,
    requestingUserId: string,
    requestingUserRole: string,
  ): Promise<Subscription> {
    log.info('Retrieving subscription', { subscriptionId, requestingUserId });

    try {
      const subscription = await this.deps.subscriptionRepo.findById(subscriptionId);
      if (!subscription) {
        throw new SubscriptionNotFoundError('Subscription not found');
      }

      if (!SubscriptionPolicy.canAccess(requestingUserId, subscription.userId, requestingUserRole)) {
        throw new SubscriptionAccessDeniedError('Access denied');
      }

      return subscription;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to retrieve subscription', { subscriptionId, error: errorMessage });
      throw error;
    }
  }

  /**
   * Retrieves all subscriptions for a user with access control.
   *
   * @param userId - The ID of the user whose subscriptions to retrieve
   * @param requestingUserId - The ID of the user requesting the subscriptions
   * @param requestingUserRole - The role of the requesting user
   * @returns Array of the user's subscriptions
   */
  async getUserSubscriptions(
    userId: string,
    requestingUserId: string,
    requestingUserRole: string,
  ): Promise<Subscription[]> {
    log.info('Retrieving user subscriptions', { userId, requestingUserId });

    try {
      if (!SubscriptionPolicy.canAccess(requestingUserId, userId, requestingUserRole)) {
        throw new SubscriptionAccessDeniedError('Access denied');
      }
      return this.deps.subscriptionRepo.findByUserId(userId);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to retrieve user subscriptions', { userId, error: errorMessage });
      throw error;
    }
  }

  /**
   * Retrieves active subscriptions for a user.
   *
   * @param userId - The ID of the user
   * @returns Array of active subscriptions
   */
  async getActiveSubscriptions(userId: string): Promise<Subscription[]> {
    log.info('Retrieving active subscriptions', { userId });

    try {
      return await this.deps.subscriptionRepo.findActiveByUserId(userId);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to retrieve active subscriptions', { userId, error: errorMessage });
      throw error;
    }
  }

  /**
   * Deducts one message from a subscription's quota.
   *
   * @param subscriptionId - The ID of the subscription to deduct from
   * @returns void
   */
  async deductSubscriptionQuota(subscriptionId: string): Promise<void> {
    log.debug('Deducting subscription quota', { subscriptionId });

    try {
      return await this.deps.subscriptionRepo.deductMessageAtomic(subscriptionId);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to deduct subscription quota', { subscriptionId, error: errorMessage });
      throw error;
    }
  }

  /**
   * Updates the auto-renew setting for a subscription.
   *
   * @param subscriptionId - The ID of the subscription to update
   * @param autoRenew - Whether to enable or disable auto-renewal
   * @param requestingUserId - The ID of the user requesting the update
   * @param requestingUserRole - The role of the requesting user
   * @returns The updated subscription
   */
  async updateAutoRenew(
    subscriptionId: string,
    autoRenew: boolean,
    requestingUserId: string,
    requestingUserRole: string,
  ): Promise<Subscription> {
    log.info('Updating auto-renew setting', { subscriptionId, autoRenew, requestingUserId });

    try {
      const subscription = await this.deps.subscriptionRepo.findById(subscriptionId);
      if (!subscription) {
        throw new SubscriptionNotFoundError('Subscription not found');
      }

      if (!SubscriptionPolicy.canAccess(requestingUserId, subscription.userId, requestingUserRole)) {
        throw new SubscriptionAccessDeniedError('Access denied');
      }

      subscription.setAutoRenew(autoRenew);
      return this.deps.subscriptionRepo.update(subscription);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to update auto-renew setting', { subscriptionId, error: errorMessage });
      throw error;
    }
  }
}

export class InvalidSubscriptionError extends Error {
  constructor(message: string) { super(message); this.name = 'InvalidSubscriptionError'; }
}
export class SubscriptionNotFoundError extends Error {
  constructor(message: string) { super(message); this.name = 'SubscriptionNotFoundError'; }
}
export class SubscriptionAccessDeniedError extends Error {
  constructor(message: string) { super(message); this.name = 'SubscriptionAccessDeniedError'; }
}
