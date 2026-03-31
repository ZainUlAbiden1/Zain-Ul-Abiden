import type { MockedAIResponse } from '../types/chat.types';
import { logger } from '../../../../shared/infrastructure/logging/logger';

const log = logger.child({ service: 'MockedAIService' });

export class MockedAIService {
  /**
   * Generates a mocked AI response simulating OpenAI API latency.
   *
   * @param question - The user's question to respond to
   * @returns Mocked AI response with token usage statistics
   */
  async generateResponse(question: string): Promise<MockedAIResponse> {
    log.debug('Generating mocked AI response');

    try {
      // Simulate OpenAI API latency (200-800ms)
      const latency = Math.floor(Math.random() * 600) + 200;
      await new Promise((resolve) => setTimeout(resolve, latency));

      const answer = `This is a mocked AI response to your question: "${question}". In a production environment, this would be replaced with an actual OpenAI API call.`;

      const promptTokens = Math.ceil(question.length / 4);
      const completionTokens = Math.ceil(answer.length / 4);

      return {
        answer,
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to generate mocked AI response', { error: errorMessage });
      throw error;
    }
  }
}
