import rateLimit from 'express-rate-limit';
import { Request } from 'express';

// Per-IP rate limiter for auth endpoints (stricter)
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many authentication attempts. Please try again later.',
    },
  },
  keyGenerator: (req: Request): string => {
    return req.ip || 'unknown';
  },
  validate: false,
});

// Per-IP + per-user rate limiter for chat endpoints
export const chatRateLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 30, // 30 requests per minute
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many chat requests. Please slow down.',
    },
  },
  keyGenerator: (req: Request): string => {
    const userId = (req as unknown as { userId?: string }).userId;
    return userId || req.ip || 'unknown';
  },
  validate: false,
});

// Per-user rate limiter for subscription endpoints
export const subscriptionRateLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 20, // 20 requests per minute
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many subscription requests. Please slow down.',
    },
  },
  keyGenerator: (req: Request): string => {
    const userId = (req as unknown as { userId?: string }).userId;
    return userId || req.ip || 'unknown';
  },
  validate: false,
});

// Global rate limiter (per IP)
export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // 200 requests per 15 min
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests from this IP. Please try again later.',
    },
  },
});
