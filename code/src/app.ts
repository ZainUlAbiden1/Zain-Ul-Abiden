import express from 'express';
import { config } from './shared/infrastructure/config';
import { prisma } from './shared/infrastructure/database/prisma-client';

// Middleware
import {
  securityHeaders,
  corsMiddleware,
  jsonParser,
  urlEncodedParser,
  preventParameterPollution,
  contentTypeValidation,
  requestTimeout,
} from './shared/infrastructure/middleware/security';
import { globalRateLimiter, chatRateLimiter, subscriptionRateLimiter, authRateLimiter } from './shared/infrastructure/middleware/rate-limiter';
import { requestContext, requestLogger } from './shared/infrastructure/middleware/request-context';
import { errorHandler } from './shared/infrastructure/middleware/error-handler';
import { authenticateToken, validateNonce } from './shared/infrastructure/middleware/auth';
import { AuthenticatedRequest } from './shared/types/authenticated-request';

// Container (lazy DI)
import { getChatController, getSubscriptionController } from './container';

// Auth routes
import { createAuthRouter } from './shared/infrastructure/auth/auth-routes';

export function createApp(): express.Express {
  const app = express();

  // ─── Global Security Middleware ───
  app.use(securityHeaders);
  app.use(corsMiddleware);
  app.use(requestTimeout(30000));
  app.use(jsonParser);
  app.use(urlEncodedParser);
  app.use(preventParameterPollution);
  app.use(globalRateLimiter);
  app.use(requestContext);
  app.use(requestLogger);

  // ─── Health Check (public) ───
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // ─── Auth Routes (public, with rate limiting) ───
  app.use('/api/v1/auth', authRateLimiter, createAuthRouter());

  // ─── Metrics (admin-protected) ───
  app.get('/metrics', authenticateToken, async (req, res, next) => {
    try {
      if ((req as AuthenticatedRequest).userRole !== 'admin') {
        res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Admin access required' } });
        return;
      }
      const [totalUsers, totalMessages, totalSubscriptions, activeSubscriptions] = await Promise.all([
        prisma.user.count(),
        prisma.chatMessage.count(),
        prisma.subscription.count(),
        prisma.subscription.count({ where: { status: 'active' } }),
      ]);
      res.json({
        data: {
          users: totalUsers,
          messages: totalMessages,
          subscriptions: { total: totalSubscriptions, active: activeSubscriptions },
          timestamp: new Date().toISOString(),
        },
      });
    } catch (error) {
      next(error);
    }
  });

  // ─── Resolve Controllers from Container ───
  const chatController = getChatController();
  const subscriptionController = getSubscriptionController();

  // ─── Protected API Routes ───
  // All routes below require authentication + nonce validation
  app.use('/api/v1/chat', authenticateToken, validateNonce, contentTypeValidation, chatRateLimiter, chatController.router);
  app.use('/api/v1/subscriptions', authenticateToken, validateNonce, contentTypeValidation, subscriptionRateLimiter, subscriptionController.router);

  // ─── 404 Handler ───
  app.use((_req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Endpoint not found' },
    });
  });

  // ─── Error Handler ───
  app.use(errorHandler);

  return app;
}
