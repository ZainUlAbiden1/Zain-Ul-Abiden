import crypto from 'crypto';
import { ChatMessage } from '../entities/chat-message';
import type { ChatMessageProps } from '../entities/chat-message';
import { QuotaPolicy } from '../policies/quota-policy';
import type { ChatServiceDeps } from '../types/chat.types';
import { logger } from '../../../../shared/infrastructure/logging/logger';

const log = logger.child({ service: 'ChatService' });

export class ChatService {
  constructor(private readonly deps: ChatServiceDeps) {}

  /**
   * Sends a chat message by checking quota, generating AI response, and storing the message.
   *
   * @param userId - The ID of the user sending the message
   * @param question - The question to send to the AI
   * @returns The created chat message with AI response
   */
  async sendMessage(userId: string, question: string): Promise<ChatMessage> {
    log.info('Sending chat message', { userId });

    try {
      // 1. Check quota
      const quota = await this.deps.userQuotaRepo.findOrCreateForCurrentMonth(userId);
      const subscriptions = await this.deps.getActiveSubscriptions(userId);
      const quotaCheck = QuotaPolicy.checkQuota(quota, subscriptions);

      if (!quotaCheck.allowed) {
        throw new QuotaExhaustedError(quotaCheck.reason || 'Quota exceeded');
      }

      // 2. Generate mocked AI response (simulates latency)
      const aiResponse = await this.deps.generateMockedResponse(question);

      // 3. Deduct quota (free or subscription)
      if (quotaCheck.source === 'free') {
        quota.consumeFreeMessage();
        await this.deps.userQuotaRepo.save(quota);
      } else if (quotaCheck.subscriptionId) {
        await this.deps.deductSubscriptionQuota(quotaCheck.subscriptionId);
      }

      // 4. Store chat message
      const messageProps: ChatMessageProps = {
        userId,
        question,
        answer: aiResponse.answer,
        promptTokens: aiResponse.promptTokens,
        completionTokens: aiResponse.completionTokens,
        totalTokens: aiResponse.totalTokens,
      };

      const chatMessage = ChatMessage.create(crypto.randomUUID(), messageProps);
      return this.deps.chatMessageRepo.save(chatMessage);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to send chat message', { userId, error: errorMessage });
      throw error;
    }
  }

  /**
   * Retrieves chat messages for a user with pagination.
   *
   * @param userId - The ID of the user whose messages to retrieve
   * @param limit - Maximum number of messages to return
   * @param offset - Number of messages to skip
   * @returns Array of chat messages
   */
  async getMessages(userId: string, limit = 20, offset = 0): Promise<ChatMessage[]> {
    log.info('Retrieving chat messages', { userId });

    try {
      return await this.deps.chatMessageRepo.findByUserId(userId, limit, offset);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to retrieve chat messages', { userId, error: errorMessage });
      throw error;
    }
  }

  /**
   * Retrieves a specific chat message by ID with access control.
   *
   * @param id - The message ID to retrieve
   * @param requestingUserId - The ID of the user requesting the message
   * @param requestingUserRole - The role of the requesting user
   * @returns The requested chat message
   */
  async getMessageById(id: string, requestingUserId: string, requestingUserRole: string): Promise<ChatMessage> {
    log.info('Retrieving chat message by ID', { messageId: id, requestingUserId });

    try {
      const chatMessage = await this.deps.chatMessageRepo.findById(id);
      if (!chatMessage) {
        throw new ChatNotFoundError('Chat message not found');
      }
      if (!QuotaPolicy.canAccessChat(requestingUserId, chatMessage.userId, requestingUserRole)) {
        throw new ChatAccessDeniedError('You do not have access to this chat');
      }
      return chatMessage;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to retrieve chat message by ID', { messageId: id, error: errorMessage });
      throw error;
    }
  }
}

export class QuotaExhaustedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QuotaExhaustedError';
  }
}

export class ChatNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChatNotFoundError';
  }
}

export class ChatAccessDeniedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChatAccessDeniedError';
  }
}
