import type { UserQuota } from '../entities/user-quota';
import type { SubscriptionQuotaInfo, QuotaCheckResult } from '../types/quota.types';

export class QuotaPolicy {
  static checkQuota(
    quota: UserQuota | null,
    subscriptions: SubscriptionQuotaInfo[],
  ): QuotaCheckResult {
    // 1. Check free quota first
    if (quota && quota.hasFreeMessages) {
      return { allowed: true, source: 'free' };
    }

    // 2. Check subscriptions - find the one with latest remaining quota
    const activeSubscriptions = subscriptions
      .filter((subscription) => subscription.isActive)
      .sort((subscriptionA, subscriptionB) => {
        // Unlimited first, then by remaining messages descending
        if (subscriptionA.isUnlimited) return -1;
        if (subscriptionB.isUnlimited) return 1;
        return subscriptionB.remainingMessages - subscriptionA.remainingMessages;
      });

    if (activeSubscriptions.length === 0) {
      return {
        allowed: false,
        source: 'subscription',
        reason: 'No active subscription. Free quota exhausted.',
      };
    }

    const bestSubscription = activeSubscriptions[0];
    if (bestSubscription.isUnlimited || bestSubscription.remainingMessages > 0) {
      return {
        allowed: true,
        source: 'subscription',
        subscriptionId: bestSubscription.id,
      };
    }

    return {
      allowed: false,
      source: 'subscription',
      reason: 'All subscription quotas exhausted.',
    };
  }

  // Domain policy: user can only access their own chats
  static canAccessChat(requestingUserId: string, chatOwnerId: string, requestingUserRole: string): boolean {
    if (requestingUserRole === 'admin') return true;
    return requestingUserId === chatOwnerId;
  }
}
