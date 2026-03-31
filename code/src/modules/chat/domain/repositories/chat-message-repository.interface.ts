import { ChatMessage } from '../entities/chat-message';

export interface IChatMessageRepository {
  save(message: ChatMessage): Promise<ChatMessage>;
  findById(id: string): Promise<ChatMessage | null>;
  findByUserId(userId: string, limit?: number, offset?: number): Promise<ChatMessage[]>;
  countByUserId(userId: string): Promise<number>;
}
