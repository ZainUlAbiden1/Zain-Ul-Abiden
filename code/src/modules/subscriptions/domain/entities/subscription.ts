import crypto from 'crypto';

export type SubscriptionTier = 'Basic' | 'Pro' | 'Enterprise';
export type BillingCycle = 'Monthly' | 'Yearly';
export type SubscriptionStatus = 'active' | 'inactive';

export interface SubscriptionProps {
  userId: string;
  tier: SubscriptionTier;
  billingCycle: BillingCycle;
  maxMessages: number;
  remainingMessages: number;
  price: number;
  startDate: Date;
  endDate: Date;
  renewalDate: Date;
  autoRenew: boolean;
  status: SubscriptionStatus;
}

export class Subscription {
  private readonly _id: string;
  private _props: SubscriptionProps;
  private readonly _createdAt: Date;
  private _updatedAt: Date;

  private constructor(id: string, props: SubscriptionProps, createdAt: Date, updatedAt: Date) {
    this._id = id;
    this._props = { ...props };
    this._createdAt = createdAt;
    this._updatedAt = updatedAt;
  }

  static create(id: string, props: SubscriptionProps, createdAt?: Date, updatedAt?: Date): Subscription {
    Subscription.validateTier(props.tier);
    return new Subscription(id, props, createdAt || new Date(), updatedAt || new Date());
  }

  static getTierConfig(tier: SubscriptionTier): { maxMessages: number; monthlyPrice: number } {
    const configs: Record<SubscriptionTier, { maxMessages: number; monthlyPrice: number }> = {
      Basic: { maxMessages: 10, monthlyPrice: 9.99 },
      Pro: { maxMessages: 100, monthlyPrice: 29.99 },
      Enterprise: { maxMessages: -1, monthlyPrice: 99.99 }, // -1 = unlimited
    };
    return configs[tier];
  }

  private static validateTier(tier: SubscriptionTier): void {
    if (!['Basic', 'Pro', 'Enterprise'].includes(tier)) {
      throw new Error(`Invalid subscription tier: ${tier}`);
    }
  }

  // Getters
  get id(): string { return this._id; }
  get userId(): string { return this._props.userId; }
  get tier(): SubscriptionTier { return this._props.tier; }
  get billingCycle(): BillingCycle { return this._props.billingCycle; }
  get maxMessages(): number { return this._props.maxMessages; }
  get remainingMessages(): number { return this._props.remainingMessages; }
  get price(): number { return this._props.price; }
  get startDate(): Date { return this._props.startDate; }
  get endDate(): Date { return this._props.endDate; }
  get renewalDate(): Date { return this._props.renewalDate; }
  get autoRenew(): boolean { return this._props.autoRenew; }
  get status(): SubscriptionStatus { return this._props.status; }
  get createdAt(): Date { return this._createdAt; }
  get updatedAt(): Date { return this._updatedAt; }

  get isActive(): boolean {
    return this._props.status === 'active';
  }

  get isUnlimited(): boolean {
    return this._props.maxMessages === -1;
  }

  get isExpired(): boolean {
    return new Date() > this._props.endDate;
  }

  deductMessage(): void {
    if (!this.isActive) {
      throw new Error('Cannot deduct from inactive subscription');
    }
    if (this.isUnlimited) return;
    if (this._props.remainingMessages <= 0) {
      throw new Error('No remaining messages in subscription');
    }
    this._props.remainingMessages -= 1;
    this._updatedAt = new Date();
  }

  cancel(): void {
    this._props.autoRenew = false;
    this._updatedAt = new Date();
    // Subscription remains active until endDate
  }

  deactivate(): void {
    this._props.status = 'inactive';
    this._props.autoRenew = false;
    this._updatedAt = new Date();
  }

  renew(): Subscription {
    if (!this._props.autoRenew) {
      throw new Error('Auto-renew is disabled');
    }

    const newStart = new Date(this._props.endDate);
    const newEnd = new Date(newStart);
    if (this._props.billingCycle === 'Monthly') {
      newEnd.setMonth(newEnd.getMonth() + 1);
    } else {
      newEnd.setFullYear(newEnd.getFullYear() + 1);
    }
    const newRenewal = new Date(newEnd);

    const tierConfig = Subscription.getTierConfig(this._props.tier);
    return Subscription.create(crypto.randomUUID(), {
      userId: this._props.userId,
      tier: this._props.tier,
      billingCycle: this._props.billingCycle,
      maxMessages: tierConfig.maxMessages,
      remainingMessages: tierConfig.maxMessages === -1 ? -1 : tierConfig.maxMessages,
      price: this._props.price,
      startDate: newStart,
      endDate: newEnd,
      renewalDate: newRenewal,
      autoRenew: true,
      status: 'active',
    });
  }

  setAutoRenew(value: boolean): void {
    this._props.autoRenew = value;
    this._updatedAt = new Date();
  }
}
