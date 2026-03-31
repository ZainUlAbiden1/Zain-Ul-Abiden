import type { Subscription, SubscriptionTier } from '../entities/subscription';

export class SubscriptionPolicy {
  // Domain policy: user can only access their own subscriptions
  static canAccess(requestingUserId: string, subscriptionOwnerId: string, requestingUserRole: string): boolean {
    if (requestingUserRole === 'admin') return true;
    return requestingUserId === subscriptionOwnerId;
  }

  // Domain policy: user can only cancel their own subscriptions
  static canCancel(requestingUserId: string, subscription: Subscription, requestingUserRole: string): boolean {
    if (requestingUserRole === 'admin') return true;
    return requestingUserId === subscription.userId && subscription.isActive;
  }

  // Domain policy: validate subscription creation
  static canCreate(tier: SubscriptionTier): boolean {
    return ['Basic', 'Pro', 'Enterprise'].includes(tier);
  }
}
