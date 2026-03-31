import type { SubscriptionQuotaInfo } from './quota.types';
import type { IChatMessageRepository } from '../repositories/chat-message-repository.interface';
import type { IUserQuotaRepository } from '../repositories/user-quota-repository.interface';

export interface MockedAIResponse {
  answer: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ChatServiceDeps {
  chatMessageRepo: IChatMessageRepository;
  userQuotaRepo: IUserQuotaRepository;
  getActiveSubscriptions: (userId: string) => Promise<SubscriptionQuotaInfo[]>;
  deductSubscriptionQuota: (subscriptionId: string) => Promise<void>;
  generateMockedResponse: (question: string) => Promise<MockedAIResponse>;
}
