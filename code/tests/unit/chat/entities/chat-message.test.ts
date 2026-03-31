import { ChatMessage } from '../../../../src/modules/chat/domain/entities/chat-message';

describe('ChatMessage', () => {
  it('should create a valid chat message', () => {
    const msg = ChatMessage.create('test-id', {
      userId: 'user-1',
      question: 'What is AI?',
      answer: 'AI is artificial intelligence.',
      promptTokens: 10,
      completionTokens: 20,
      totalTokens: 30,
    });
    expect(msg.id).toBe('test-id');
    expect(msg.userId).toBe('user-1');
    expect(msg.question).toBe('What is AI?');
    expect(msg.answer).toBe('AI is artificial intelligence.');
    expect(msg.totalTokens).toBe(30);
    expect(msg.createdAt).toBeInstanceOf(Date);
  });

  it('should throw error for empty question', () => {
    expect(() =>
      ChatMessage.create('test-id', {
        userId: 'user-1',
        question: '',
        answer: 'response',
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      }),
    ).toThrow('Question cannot be empty');
  });

  it('should throw error for whitespace-only question', () => {
    expect(() =>
      ChatMessage.create('test-id', {
        userId: 'user-1',
        question: '   ',
        answer: 'response',
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      }),
    ).toThrow('Question cannot be empty');
  });

  it('should throw error for missing userId', () => {
    expect(() =>
      ChatMessage.create('test-id', {
        userId: '',
        question: 'Hello?',
        answer: 'Hi!',
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      }),
    ).toThrow('User ID is required');
  });
});
