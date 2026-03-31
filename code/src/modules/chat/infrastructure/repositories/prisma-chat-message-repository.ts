import { PrismaClient } from '@prisma/client';
import { ChatMessage } from '../../domain/entities/chat-message';
import type { IChatMessageRepository } from '../../domain/repositories/chat-message-repository.interface';
import { logger } from '../../../../shared/infrastructure/logging/logger';

const log = logger.child({ repository: 'PrismaChatMessageRepository' });

export class PrismaChatMessageRepository implements IChatMessageRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Persists a chat message to the database.
   *
   * @param message - The chat message entity to save
   * @returns The persisted chat message
   */
  async save(message: ChatMessage): Promise<ChatMessage> {
    try {
      const messageRecord = await this.prisma.chatMessage.create({
        data: {
          id: message.id,
          userId: message.userId,
          question: message.question,
          answer: message.answer,
          promptTokens: message.promptTokens,
          completionTokens: message.completionTokens,
          totalTokens: message.totalTokens,
          createdAt: message.createdAt,
        },
      });
      return ChatMessage.create(messageRecord.id, {
        userId: messageRecord.userId,
        question: messageRecord.question,
        answer: messageRecord.answer,
        promptTokens: messageRecord.promptTokens,
        completionTokens: messageRecord.completionTokens,
        totalTokens: messageRecord.totalTokens,
      }, messageRecord.createdAt);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to save chat message', { messageId: message.id, error: errorMessage });
      throw error;
    }
  }

  /**
   * Finds a chat message by its unique ID.
   *
   * @param id - The UUID of the message to find
   * @returns The chat message or null if not found
   */
  async findById(id: string): Promise<ChatMessage | null> {
    try {
      const messageRecord = await this.prisma.chatMessage.findUnique({ where: { id } });
      if (!messageRecord) return null;
      return ChatMessage.create(messageRecord.id, {
        userId: messageRecord.userId,
        question: messageRecord.question,
        answer: messageRecord.answer,
        promptTokens: messageRecord.promptTokens,
        completionTokens: messageRecord.completionTokens,
        totalTokens: messageRecord.totalTokens,
      }, messageRecord.createdAt);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to find chat message by ID', { messageId: id, error: errorMessage });
      throw error;
    }
  }

  /**
   * Finds all chat messages for a user with pagination.
   *
   * @param userId - The ID of the user whose messages to retrieve
   * @param limit - Maximum number of messages to return
   * @param offset - Number of messages to skip
   * @returns Array of chat messages
   */
  async findByUserId(userId: string, limit = 20, offset = 0): Promise<ChatMessage[]> {
    try {
      const messageRecords = await this.prisma.chatMessage.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      });
      return messageRecords.map((messageRecord) =>
        ChatMessage.create(messageRecord.id, {
          userId: messageRecord.userId,
          question: messageRecord.question,
          answer: messageRecord.answer,
          promptTokens: messageRecord.promptTokens,
          completionTokens: messageRecord.completionTokens,
          totalTokens: messageRecord.totalTokens,
        }, messageRecord.createdAt),
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to find chat messages by user ID', { userId, error: errorMessage });
      throw error;
    }
  }

  /**
   * Counts the total number of chat messages for a user.
   *
   * @param userId - The ID of the user whose messages to count
   * @returns The total message count
   */
  async countByUserId(userId: string): Promise<number> {
    try {
      return await this.prisma.chatMessage.count({ where: { userId } });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to count chat messages', { userId, error: errorMessage });
      throw error;
    }
  }
}
