import { ChatService, QuotaExhaustedError } from '../../../../src/modules/chat/domain/services/chat-service';
import { ChatMessage } from '../../../../src/modules/chat/domain/entities/chat-message';
import { UserQuota } from '../../../../src/modules/chat/domain/entities/user-quota';

describe('ChatService', () => {
  const mockChatMessageRepo = {
    save: jest.fn(),
    findById: jest.fn(),
    findByUserId: jest.fn(),
    countByUserId: jest.fn(),
  };

  const mockUserQuotaRepo = {
    findOrCreateForCurrentMonth: jest.fn(),
    save: jest.fn(),
  };

  const mockGetActiveSubscriptions = jest.fn();
  const mockDeductSubscriptionQuota = jest.fn();
  const mockGenerateMockedResponse = jest.fn();

  let chatService: ChatService;

  beforeEach(() => {
    jest.clearAllMocks();
    chatService = new ChatService({
      chatMessageRepo: mockChatMessageRepo,
      userQuotaRepo: mockUserQuotaRepo,
      getActiveSubscriptions: mockGetActiveSubscriptions,
      deductSubscriptionQuota: mockDeductSubscriptionQuota,
      generateMockedResponse: mockGenerateMockedResponse,
    });
  });

  describe('sendMessage', () => {
    it('should send message using free quota', async () => {
      const quota = UserQuota.create('q1', { userId: 'u1', month: 1, year: 2026, freeMessagesUsed: 0 });
      mockUserQuotaRepo.findOrCreateForCurrentMonth.mockResolvedValue(quota);
      mockGetActiveSubscriptions.mockResolvedValue([]);
      mockGenerateMockedResponse.mockResolvedValue({
        answer: 'mocked answer',
        promptTokens: 5,
        completionTokens: 10,
        totalTokens: 15,
      });
      mockChatMessageRepo.save.mockImplementation((msg: ChatMessage) => Promise.resolve(msg));
      mockUserQuotaRepo.save.mockResolvedValue(quota);

      const result = await chatService.sendMessage('u1', 'Hello?');
      expect(result.question).toBe('Hello?');
      expect(result.answer).toBe('mocked answer');
      expect(mockUserQuotaRepo.save).toHaveBeenCalled();
      expect(mockDeductSubscriptionQuota).not.toHaveBeenCalled();
    });

    it('should send message using subscription when free quota exhausted', async () => {
      const quota = UserQuota.create('q1', { userId: 'u1', month: 1, year: 2026, freeMessagesUsed: 3 });
      mockUserQuotaRepo.findOrCreateForCurrentMonth.mockResolvedValue(quota);
      mockGetActiveSubscriptions.mockResolvedValue([
        { id: 'sub-1', tier: 'Basic', remainingMessages: 5, isActive: true, isUnlimited: false },
      ]);
      mockGenerateMockedResponse.mockResolvedValue({
        answer: 'sub answer',
        promptTokens: 5,
        completionTokens: 10,
        totalTokens: 15,
      });
      mockChatMessageRepo.save.mockImplementation((msg: ChatMessage) => Promise.resolve(msg));

      const result = await chatService.sendMessage('u1', 'Hello?');
      expect(result.answer).toBe('sub answer');
      expect(mockDeductSubscriptionQuota).toHaveBeenCalledWith('sub-1');
    });

    it('should throw QuotaExhaustedError when no quota available', async () => {
      const quota = UserQuota.create('q1', { userId: 'u1', month: 1, year: 2026, freeMessagesUsed: 3 });
      mockUserQuotaRepo.findOrCreateForCurrentMonth.mockResolvedValue(quota);
      mockGetActiveSubscriptions.mockResolvedValue([]);

      await expect(chatService.sendMessage('u1', 'Hello?')).rejects.toThrow(QuotaExhaustedError);
    });
  });
});
