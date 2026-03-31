import { Subscription } from '../entities/subscription';
import type { BillingServiceDeps } from '../types/subscription.types';
import { logger } from '../../../../shared/infrastructure/logging/logger';

const log = logger.child({ service: 'BillingService' });

export class BillingService {
  constructor(private readonly deps: BillingServiceDeps) {}

  /**
   * Processes all subscriptions due for renewal by simulating payment and renewing or deactivating.
   *
   * @returns An object with counts of renewed and failed subscriptions
   */
  async processRenewals(): Promise<{ renewed: number; failed: number }> {
    log.info('Processing subscription renewals');

    try {
      const dueSubscriptions = await this.deps.subscriptionRepo.findDueForRenewal();
      let renewedCount = 0;
      let failedCount = 0;

      for (const subscription of dueSubscriptions) {
        const paymentSuccess = this.simulatePayment();

        if (paymentSuccess) {
          const renewedSubscription = subscription.renew();
          await this.deps.subscriptionRepo.save(renewedSubscription);
          // Deactivate old subscription
          subscription.deactivate();
          await this.deps.subscriptionRepo.update(subscription);
          renewedCount++;
        } else {
          // Payment failed - deactivate
          subscription.deactivate();
          await this.deps.subscriptionRepo.update(subscription);
          failedCount++;
        }
      }

      log.info('Subscription renewals processed', { renewedCount, failedCount });
      return { renewed: renewedCount, failed: failedCount };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to process subscription renewals', { error: errorMessage });
      throw error;
    }
  }

  private simulatePayment(): boolean {
    // Random 80% success, 20% failure
    return Math.random() > 0.2;
  }
}
