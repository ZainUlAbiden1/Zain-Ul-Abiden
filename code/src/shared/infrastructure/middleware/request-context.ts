import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../../types/authenticated-request';
import { logger } from '../logging/logger';

const log = logger.child({ module: 'requestContext' });

export function requestContext(req: Request, _res: Response, next: NextFunction): void {
  const authReq = req as AuthenticatedRequest;
  const requestId = (req.headers['x-request-id'] as string) || crypto.randomUUID();
  authReq.requestId = requestId;
  authReq.startTime = Date.now();
  next();
}

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const authReq = req as AuthenticatedRequest;
  const startTime = authReq.startTime || Date.now();

  res.on('finish', () => {
    const duration = Date.now() - startTime;
    log.info('Request completed', {
      requestId: authReq.requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      userId: authReq.userId || 'anonymous',
    });
  });

  next();
}
