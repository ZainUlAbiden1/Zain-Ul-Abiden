import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../../types/authenticated-request';
import { AppError } from '../../errors/app-error';
import { logger } from '../logging/logger';

const log = logger.child({ module: 'errorHandler' });

export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction): void {
  const requestId = (req as AuthenticatedRequest).requestId || 'unknown';

  if (err instanceof AppError) {
    log.warn('Application error', {
      requestId,
      code: err.code,
      message: err.message,
      statusCode: err.statusCode,
      path: req.path,
    });
    res.status(err.statusCode).json(err.toJSON());
    return;
  }

  log.error('Unhandled error', {
    requestId,
    error: err.message,
    stack: err.stack,
    path: req.path,
  });

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    },
  });
}
