import { Response, NextFunction, Router } from 'express';
import { z } from 'zod';
import xss from 'xss';
import type { AuthenticatedRequest } from '../../../../shared/types/authenticated-request';
import { ChatService, QuotaExhaustedError, ChatNotFoundError, ChatAccessDeniedError } from '../../domain/services/chat-service';
import { validate } from '../../../../shared/infrastructure/middleware/validate';
import { DomainErrors } from '../../../../shared/errors/app-error';

const sendMessageSchema = z.object({
  body: z.object({
    question: z.string().min(1).max(2000),
  }).strict(),
  query: z.object({}).strict(),
  params: z.object({}).strict(),
});

const getMessagesSchema = z.object({
  body: z.object({}).strict().optional(),
  query: z.object({
    limit: z.string().regex(/^\d+$/).optional(),
    offset: z.string().regex(/^\d+$/).optional(),
  }).strict(),
  params: z.object({}).strict(),
});

const getMessageByIdSchema = z.object({
  body: z.object({}).strict().optional(),
  query: z.object({}).strict(),
  params: z.object({
    id: z.string().uuid(),
  }).strict(),
});

export class ChatController {
  public readonly router: Router;

  constructor(private readonly chatService: ChatService) {
    this.router = Router();
    this.setupRoutes();
  }

  private setupRoutes(): void {
    this.router.post('/', validate(sendMessageSchema), this.sendMessage.bind(this));
    this.router.get('/', validate(getMessagesSchema), this.getMessages.bind(this));
    this.router.get('/:id', validate(getMessageByIdSchema), this.getMessageById.bind(this));
  }

  /**
   * Sends a new chat message and returns the AI response.
   *
   * @param req - Express request with question in body
   * @param res - Express response object
   * @param next - Express next function for error handling
   * @returns {void} Sends JSON response with the chat message to the client
   */
  private async sendMessage(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.userId!;
      const question = xss(req.body.question);

      const chatMessage = await this.chatService.sendMessage(userId, question);

      res.status(201).json({
        data: {
          id: chatMessage.id,
          question: chatMessage.question,
          answer: chatMessage.answer,
          tokenUsage: {
            promptTokens: chatMessage.promptTokens,
            completionTokens: chatMessage.completionTokens,
            totalTokens: chatMessage.totalTokens,
          },
          createdAt: chatMessage.createdAt.toISOString(),
        },
      });
    } catch (error) {
      if (error instanceof QuotaExhaustedError) {
        next(DomainErrors.quotaExceeded(error.message));
      } else {
        next(error);
      }
    }
  }

  /**
   * Retrieves paginated chat messages for the authenticated user.
   *
   * @param req - Express request with optional limit and offset query params
   * @param res - Express response object
   * @param next - Express next function for error handling
   * @returns {void} Sends JSON response with chat messages to the client
   */
  private async getMessages(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.userId!;
      const limit = Math.min(parseInt(req.query.limit as string || '20', 10), 100);
      const offset = parseInt(req.query.offset as string || '0', 10);

      const chatMessages = await this.chatService.getMessages(userId, limit, offset);

      res.json({
        data: chatMessages.map((chatMessage) => ({
          id: chatMessage.id,
          question: chatMessage.question,
          answer: chatMessage.answer,
          tokenUsage: {
            promptTokens: chatMessage.promptTokens,
            completionTokens: chatMessage.completionTokens,
            totalTokens: chatMessage.totalTokens,
          },
          createdAt: chatMessage.createdAt.toISOString(),
        })),
        pagination: { limit, offset },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Retrieves a specific chat message by ID.
   *
   * @param req - Express request with message ID in params
   * @param res - Express response object
   * @param next - Express next function for error handling
   * @returns {void} Sends JSON response with the chat message to the client
   */
  private async getMessageById(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const paramId = req.params.id;
      const messageId = Array.isArray(paramId) ? paramId[0] : paramId;
      const chatMessage = await this.chatService.getMessageById(
        messageId as string,
        req.userId!,
        req.userRole!,
      );

      res.json({
        data: {
          id: chatMessage.id,
          question: chatMessage.question,
          answer: chatMessage.answer,
          tokenUsage: {
            promptTokens: chatMessage.promptTokens,
            completionTokens: chatMessage.completionTokens,
            totalTokens: chatMessage.totalTokens,
          },
          createdAt: chatMessage.createdAt.toISOString(),
        },
      });
    } catch (error) {
      if (error instanceof ChatNotFoundError) {
        next(DomainErrors.notFound(error.message));
      } else if (error instanceof ChatAccessDeniedError) {
        next(DomainErrors.forbidden(error.message));
      } else {
        next(error);
      }
    }
  }
}
