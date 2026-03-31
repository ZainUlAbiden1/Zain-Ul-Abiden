import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import * as jose from 'jose';
import { config } from '../config';
import { prisma } from '../database/prisma-client';
import { logger } from '../logging/logger';
import { DomainErrors } from '../../errors/app-error';

const log = logger.child({ module: 'authRoutes' });

export function createAuthRouter(): Router {
  const router = Router();

  // POST /api/v1/auth/callback
  // Exchange Auth0 authorization code for tokens and create a session
  router.post('/callback', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { code, redirect_uri } = req.body as { code?: string; redirect_uri?: string };
      if (!code || !redirect_uri) {
        throw DomainErrors.validationError('Missing code or redirect_uri');
      }

      // Exchange code for tokens with Auth0
      const tokenResponse = await fetch(`https://${config.auth0.domain}/oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grant_type: 'authorization_code',
          client_id: config.auth0.clientId,
          client_secret: config.auth0.clientSecret,
          code,
          redirect_uri,
        }),
      });

      if (!tokenResponse.ok) {
        const errorBody = await tokenResponse.text();
        log.warn('Auth0 token exchange failed', {
          status: tokenResponse.status,
          body: errorBody,
        });
        throw DomainErrors.unauthorized('Authentication failed');
      }

      const tokens = (await tokenResponse.json()) as {
        access_token: string;
        id_token?: string;
        expires_in: number;
        token_type: string;
      };

      // Decode the access token to get user info
      const decoded = jose.decodeJwt(tokens.access_token);
      if (!decoded.sub) {
        throw DomainErrors.unauthorized('Invalid token: missing subject');
      }

      // Find or create local user
      let user = await prisma.user.findUnique({
        where: { externalId: decoded.sub },
      });

      if (!user) {
        const email = (decoded.email as string) || `${decoded.sub}@auth0.user`;
        user = await prisma.user.create({
          data: {
            externalId: decoded.sub,
            email,
            role: 'user',
          },
        });
      }

      // Create session-bound token record
      const tokenHash = crypto.createHash('sha256').update(tokens.access_token).digest('hex');
      const expiresAt = new Date(Date.now() + tokens.expires_in * 1000);

      await prisma.userSession.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      res.json({
        data: {
          accessToken: tokens.access_token,
          expiresIn: tokens.expires_in,
          tokenType: tokens.token_type,
          user: {
            id: user.id,
            email: user.email,
            role: user.role,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  });

  // POST /api/v1/auth/logout
  // Invalidate session
  router.post('/logout', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw DomainErrors.unauthorized('Missing authorization header');
      }

      const bearerToken = authHeader.substring(7);
      const tokenHash = crypto.createHash('sha256').update(bearerToken).digest('hex');

      await prisma.userSession.deleteMany({
        where: { tokenHash },
      });

      res.json({ data: { message: 'Logged out successfully' } });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
