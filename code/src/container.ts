import { prisma } from './shared/infrastructure/database/prisma-client';

// Repositories
import { PrismaChatMessageRepository } from './modules/chat/infrastructure/repositories/prisma-chat-message-repository';
import { PrismaUserQuotaRepository } from './modules/chat/infrastructure/repositories/prisma-user-quota-repository';
import { PrismaSubscriptionRepository } from './modules/subscriptions/infrastructure/repositories/prisma-subscription-repository';

// Domain Services
import { ChatService } from './modules/chat/domain/services/chat-service';
import { MockedAIService } from './modules/chat/domain/services/mocked-ai-service';
import { SubscriptionService } from './modules/subscriptions/domain/services/subscription-service';
import { BillingService } from './modules/subscriptions/domain/services/billing-service';

// Controllers
import { ChatController } from './modules/chat/interface/controllers/chat-controller';
import { SubscriptionController } from './modules/subscriptions/interface/controllers/subscription-controller';

// ─── Lazy Singleton Container ───

let _chatMessageRepo: PrismaChatMessageRepository | null = null;
let _userQuotaRepo: PrismaUserQuotaRepository | null = null;
let _subscriptionRepo: PrismaSubscriptionRepository | null = null;
let _mockedAIService: MockedAIService | null = null;
let _subscriptionService: SubscriptionService | null = null;
let _billingService: BillingService | null = null;
let _chatService: ChatService | null = null;
let _chatController: ChatController | null = null;
let _subscriptionController: SubscriptionController | null = null;

// ─── Repository Getters ───

export function getChatMessageRepo(): PrismaChatMessageRepository {
  if (!_chatMessageRepo) {
    _chatMessageRepo = new PrismaChatMessageRepository(prisma);
  }
  return _chatMessageRepo;
}

export function getUserQuotaRepo(): PrismaUserQuotaRepository {
  if (!_userQuotaRepo) {
    _userQuotaRepo = new PrismaUserQuotaRepository(prisma);
  }
  return _userQuotaRepo;
}

export function getSubscriptionRepo(): PrismaSubscriptionRepository {
  if (!_subscriptionRepo) {
    _subscriptionRepo = new PrismaSubscriptionRepository(prisma);
  }
  return _subscriptionRepo;
}

// ─── Service Getters ───

export function getMockedAIService(): MockedAIService {
  if (!_mockedAIService) {
    _mockedAIService = new MockedAIService();
  }
  return _mockedAIService;
}

export function getSubscriptionService(): SubscriptionService {
  if (!_subscriptionService) {
    _subscriptionService = new SubscriptionService({ subscriptionRepo: getSubscriptionRepo() });
  }
  return _subscriptionService;
}

export function getBillingService(): BillingService {
  if (!_billingService) {
    _billingService = new BillingService({ subscriptionRepo: getSubscriptionRepo() });
  }
  return _billingService;
}

export function getChatService(): ChatService {
  if (!_chatService) {
    const subscriptionRepo = getSubscriptionRepo();
    const mockedAIService = getMockedAIService();

    _chatService = new ChatService({
      chatMessageRepo: getChatMessageRepo(),
      userQuotaRepo: getUserQuotaRepo(),
      getActiveSubscriptions: async (userId: string) => {
        const activeSubscriptions = await subscriptionRepo.findActiveByUserId(userId);
        return activeSubscriptions.map((activeSubscription) => ({
          id: activeSubscription.id,
          tier: activeSubscription.tier,
          remainingMessages: activeSubscription.remainingMessages,
          isActive: activeSubscription.isActive,
          isUnlimited: activeSubscription.isUnlimited,
        }));
      },
      deductSubscriptionQuota: async (subscriptionId: string) => {
        await subscriptionRepo.deductMessageAtomic(subscriptionId);
      },
      generateMockedResponse: (question: string) => mockedAIService.generateResponse(question),
    });
  }
  return _chatService;
}

// ─── Controller Getters ───

export function getChatController(): ChatController {
  if (!_chatController) {
    _chatController = new ChatController(getChatService());
  }
  return _chatController;
}

export function getSubscriptionController(): SubscriptionController {
  if (!_subscriptionController) {
    _subscriptionController = new SubscriptionController(getSubscriptionService(), getBillingService());
  }
  return _subscriptionController;
}
