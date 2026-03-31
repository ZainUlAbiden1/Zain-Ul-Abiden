export interface ChatMessageProps {
  userId: string;
  question: string;
  answer: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export class ChatMessage {
  private readonly _id: string;
  private readonly _props: ChatMessageProps;
  private readonly _createdAt: Date;

  private constructor(id: string, props: ChatMessageProps, createdAt: Date) {
    this._id = id;
    this._props = props;
    this._createdAt = createdAt;
  }

  static create(id: string, props: ChatMessageProps, createdAt?: Date): ChatMessage {
    if (!props.question || props.question.trim().length === 0) {
      throw new Error('Question cannot be empty');
    }
    if (!props.userId) {
      throw new Error('User ID is required');
    }
    return new ChatMessage(id, props, createdAt || new Date());
  }

  get id(): string { return this._id; }
  get userId(): string { return this._props.userId; }
  get question(): string { return this._props.question; }
  get answer(): string { return this._props.answer; }
  get promptTokens(): number { return this._props.promptTokens; }
  get completionTokens(): number { return this._props.completionTokens; }
  get totalTokens(): number { return this._props.totalTokens; }
  get createdAt(): Date { return this._createdAt; }
}
