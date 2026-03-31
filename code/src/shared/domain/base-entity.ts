export abstract class BaseEntity<T> {
  protected readonly props: T;
  private readonly _id: string;
  private readonly _createdAt: Date;

  constructor(id: string, props: T, createdAt?: Date) {
    this._id = id;
    this.props = props;
    this._createdAt = createdAt || new Date();
  }

  get id(): string {
    return this._id;
  }

  get createdAt(): Date {
    return this._createdAt;
  }

  public equals(entity: BaseEntity<T>): boolean {
    return this._id === entity._id;
  }
}
