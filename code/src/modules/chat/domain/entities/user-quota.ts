export interface UserQuotaProps {
  userId: string;
  month: number;
  year: number;
  freeMessagesUsed: number;
}

export class UserQuota {
  private readonly _id: string;
  private _props: UserQuotaProps;

  private constructor(id: string, props: UserQuotaProps) {
    this._id = id;
    this._props = { ...props };
  }

  static create(id: string, props: UserQuotaProps): UserQuota {
    return new UserQuota(id, props);
  }

  static readonly FREE_MESSAGES_PER_MONTH = 3;

  get id(): string { return this._id; }
  get userId(): string { return this._props.userId; }
  get month(): number { return this._props.month; }
  get year(): number { return this._props.year; }
  get freeMessagesUsed(): number { return this._props.freeMessagesUsed; }

  get hasFreeMessages(): boolean {
    return this._props.freeMessagesUsed < UserQuota.FREE_MESSAGES_PER_MONTH;
  }

  get remainingFreeMessages(): number {
    return Math.max(0, UserQuota.FREE_MESSAGES_PER_MONTH - this._props.freeMessagesUsed);
  }

  consumeFreeMessage(): void {
    if (!this.hasFreeMessages) {
      throw new Error('No free messages remaining');
    }
    this._props.freeMessagesUsed += 1;
  }
}
