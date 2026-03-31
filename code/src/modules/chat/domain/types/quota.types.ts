export interface SubscriptionQuotaInfo {
  id: string;
  tier: string;
  remainingMessages: number;
  isActive: boolean;
  isUnlimited: boolean;
}

export interface QuotaCheckResult {
  allowed: boolean;
  source: 'free' | 'subscription';
  subscriptionId?: string;
  reason?: string;
}
