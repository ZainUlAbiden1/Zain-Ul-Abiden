import { PrismaClient } from '@prisma/client';
import { Subscription } from '../../domain/entities/subscription';
import type { SubscriptionTier, BillingCycle, SubscriptionStatus } from '../../domain/entities/subscription';
import type { ISubscriptionRepository } from '../../domain/repositories/subscription-repository.interface';
import { logger } from '../../../../shared/infrastructure/logging/logger';

const log = logger.child({ repository: 'PrismaSubscriptionRepository' });

export class PrismaSubscriptionRepository implements ISubscriptionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Persists a new subscription to the database.
   *
   * @param subscription - The subscription entity to save
   * @returns The persisted subscription
   */
  async save(subscription: Subscription): Promise<Subscription> {
    try {
      const subscriptionRecord = await this.prisma.subscription.create({
        data: {
          id: subscription.id,
          userId: subscription.userId,
          tier: subscription.tier,
          billingCycle: subscription.billingCycle,
          maxMessages: subscription.maxMessages,
          remainingMessages: subscription.remainingMessages,
          price: subscription.price,
          startDate: subscription.startDate,
          endDate: subscription.endDate,
          renewalDate: subscription.renewalDate,
          autoRenew: subscription.autoRenew,
          status: subscription.status,
        },
      });
      return this.toDomain(subscriptionRecord);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to save subscription', { subscriptionId: subscription.id, error: errorMessage });
      throw error;
    }
  }

  /**
   * Updates an existing subscription in the database.
   *
   * @param subscription - The subscription entity with updated fields
   * @returns The updated subscription
   */
  async update(subscription: Subscription): Promise<Subscription> {
    try {
      const subscriptionRecord = await this.prisma.subscription.update({
        where: { id: subscription.id },
        data: {
          remainingMessages: subscription.remainingMessages,
          autoRenew: subscription.autoRenew,
          status: subscription.status,
          renewalDate: subscription.renewalDate,
          endDate: subscription.endDate,
          updatedAt: new Date(),
        },
      });
      return this.toDomain(subscriptionRecord);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to update subscription', { subscriptionId: subscription.id, error: errorMessage });
      throw error;
    }
  }

  /**
   * Finds a subscription by its unique ID.
   *
   * @param id - The UUID of the subscription to find
   * @returns The subscription or null if not found
   */
  async findById(id: string): Promise<Subscription | null> {
    try {
      const subscriptionRecord = await this.prisma.subscription.findUnique({ where: { id } });
      if (!subscriptionRecord) return null;
      return this.toDomain(subscriptionRecord);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to find subscription by ID', { subscriptionId: id, error: errorMessage });
      throw error;
    }
  }

  /**
   * Finds all subscriptions for a user.
   *
   * @param userId - The ID of the user whose subscriptions to find
   * @returns Array of subscriptions
   */
  async findByUserId(userId: string): Promise<Subscription[]> {
    try {
      const subscriptionRecords = await this.prisma.subscription.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      });
      return subscriptionRecords.map((subscriptionRecord) => this.toDomain(subscriptionRecord));
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to find subscriptions by user ID', { userId, error: errorMessage });
      throw error;
    }
  }

  /**
   * Finds all active subscriptions for a user that have not expired.
   *
   * @param userId - The ID of the user whose active subscriptions to find
   * @returns Array of active subscriptions
   */
  async findActiveByUserId(userId: string): Promise<Subscription[]> {
    try {
      const subscriptionRecords = await this.prisma.subscription.findMany({
        where: {
          userId,
          status: 'active',
          endDate: { gt: new Date() },
        },
        orderBy: { createdAt: 'desc' },
      });
      return subscriptionRecords.map((subscriptionRecord) => this.toDomain(subscriptionRecord));
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to find active subscriptions', { userId, error: errorMessage });
      throw error;
    }
  }

  /**
   * Atomically deducts one message from a subscription's remaining messages.
   *
   * @param subscriptionId - The ID of the subscription to deduct from
   * @returns void
   */
  async deductMessageAtomic(subscriptionId: string): Promise<void> {
    try {
      // Use raw query with row-level locking for atomic, concurrent-safe deduction
      await this.prisma.$executeRaw`
        UPDATE subscriptions
        SET remaining_messages = remaining_messages - 1,
            updated_at = NOW()
        WHERE id = ${subscriptionId}::uuid
          AND status = 'active'
          AND (remaining_messages > 0 OR max_messages = -1)
      `;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to deduct message atomically', { subscriptionId, error: errorMessage });
      throw error;
    }
  }

  /**
   * Finds all subscriptions that are due for renewal.
   *
   * @returns Array of subscriptions due for renewal
   */
  async findDueForRenewal(): Promise<Subscription[]> {
    try {
      const subscriptionRecords = await this.prisma.subscription.findMany({
        where: {
          autoRenew: true,
          status: 'active',
          renewalDate: { lte: new Date() },
        },
      });
      return subscriptionRecords.map((subscriptionRecord) => this.toDomain(subscriptionRecord));
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to find subscriptions due for renewal', { error: errorMessage });
      throw error;
    }
  }

  private toDomain(subscriptionRecord: {
    id: string;
    userId: string;
    tier: string;
    billingCycle: string;
    maxMessages: number;
    remainingMessages: number;
    price: number;
    startDate: Date;
    endDate: Date;
    renewalDate: Date;
    autoRenew: boolean;
    status: string;
    createdAt: Date;
    updatedAt: Date;
  }): Subscription {
    return Subscription.create(
      subscriptionRecord.id,
      {
        userId: subscriptionRecord.userId,
        tier: subscriptionRecord.tier as SubscriptionTier,
        billingCycle: subscriptionRecord.billingCycle as BillingCycle,
        maxMessages: subscriptionRecord.maxMessages,
        remainingMessages: subscriptionRecord.remainingMessages,
        price: subscriptionRecord.price,
        startDate: subscriptionRecord.startDate,
        endDate: subscriptionRecord.endDate,
        renewalDate: subscriptionRecord.renewalDate,
        autoRenew: subscriptionRecord.autoRenew,
        status: subscriptionRecord.status as SubscriptionStatus,
      },
      subscriptionRecord.createdAt,
      subscriptionRecord.updatedAt,
    );
  }
}
