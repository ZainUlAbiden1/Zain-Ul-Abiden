import { Request, Response, NextFunction } from 'express';
import * as jose from 'jose';
import crypto from 'crypto';
import { AuthenticatedRequest } from '../../types/authenticated-request';
import { config } from '../config';
import { prisma } from '../database/prisma-client';
import { DomainErrors } from '../../errors/app-error';

let jwks: jose.JWTVerifyGetKey;

function getJwks(): jose.JWTVerifyGetKey {
  if (!jwks) {
    const jwksUrl = new URL(`https://${config.auth0.domain}/.well-known/jwks.json`);
    jwks = jose.createRemoteJWKSet(jwksUrl);
  }
  return jwks;
}

export async function authenticateToken(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw DomainErrors.unauthorized('Missing or invalid authorization header');
    }

    const token = authHeader.substring(7);

    // Verify JWT with Auth0 JWKS
    const { payload } = await jose.jwtVerify(token, getJwks(), {
      issuer: `https://${config.auth0.domain}/`,
      audience: config.auth0.audience,
    });

    if (!payload.sub) {
      throw DomainErrors.unauthorized('Invalid token: missing subject');
    }

    // Session-bound token check: hash the token and verify it's in active sessions
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const session = await prisma.userSession.findFirst({
      where: {
        tokenHash,
        expiresAt: { gt: new Date() },
      },
    });

    if (!session) {
      throw DomainErrors.unauthorized('Token not bound to an active session. Please re-authenticate.');
    }

    // Find or create local user
    let user = await prisma.user.findUnique({
      where: { externalId: payload.sub },
    });

    if (!user) {
      const email = (payload.email as string) || `${payload.sub}@unknown.com`;
      user = await prisma.user.create({
        data: {
          externalId: payload.sub,
          email,
          role: 'user',
        },
      });
    }

    const authReq = req as AuthenticatedRequest;
    authReq.userId = user.id;
    authReq.userRole = user.role;
    authReq.userEmail = user.email;

    next();
  } catch (error) {
    if (error instanceof jose.errors.JWTExpired) {
      next(DomainErrors.unauthorized('Token has expired'));
    } else if (error instanceof jose.errors.JWTClaimValidationFailed) {
      next(DomainErrors.unauthorized('Token validation failed'));
    } else if (error instanceof jose.errors.JWSSignatureVerificationFailed) {
      next(DomainErrors.unauthorized('Invalid token signature'));
    } else {
      next(error);
    }
  }
}

// Nonce + timestamp validation middleware
export async function validateNonce(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const nonce = req.headers['x-request-nonce'] as string;
    const timestamp = req.headers['x-request-timestamp'] as string;

    if (!nonce || !timestamp) {
      throw DomainErrors.nonceInvalid('Missing X-Request-Nonce or X-Request-Timestamp headers');
    }

    const requestTime = parseInt(timestamp, 10);
    const now = Date.now();
    const fiveMinutes = 5 * 60 * 1000;

    if (isNaN(requestTime) || Math.abs(now - requestTime) > fiveMinutes) {
      throw DomainErrors.nonceInvalid('Request timestamp is outside acceptable window');
    }

    const existingNonce = await prisma.usedNonce.findUnique({
      where: { nonce },
    });

    if (existingNonce) {
      throw DomainErrors.nonceInvalid('Nonce has already been used');
    }

    await prisma.usedNonce.create({
      data: {
        nonce,
        expiresAt: new Date(now + fiveMinutes),
      },
    });

    next();
  } catch (error) {
    next(error);
  }
}

// RBAC authorization middleware
export function requireRole(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authReq = req as AuthenticatedRequest;
    if (!authReq.userRole || !roles.includes(authReq.userRole)) {
      next(DomainErrors.forbidden(`Requires one of the following roles: ${roles.join(', ')}`));
      return;
    }
    next();
  };
}

// Session creation helper
export async function createSession(userId: string, token: string, expiresAt: Date): Promise<void> {
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  await prisma.userSession.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });
}
