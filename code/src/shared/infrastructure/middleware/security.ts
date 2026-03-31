import helmet from 'helmet';
import cors from 'cors';
import express, { Request, Response, NextFunction } from 'express';
import hpp from 'hpp';
import { config } from '../config';
import { DomainErrors } from '../../errors/app-error';

export const securityHeaders = helmet();

export const corsMiddleware = cors({
  origin: config.security.corsOrigin,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID', 'X-Request-Nonce', 'X-Request-Timestamp'],
  exposedHeaders: ['X-Request-ID'],
  credentials: true,
  maxAge: 600,
});

export const jsonParser = express.json({ limit: '10kb' });

export const urlEncodedParser = express.urlencoded({ extended: false, limit: '10kb' });

export const preventParameterPollution = hpp();

export function contentTypeValidation(req: Request, _res: Response, next: NextFunction): void {
  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    const contentType = req.headers['content-type'];
    if (!contentType || !contentType.includes('application/json')) {
      next(DomainErrors.validationError('Content-Type must be application/json'));
      return;
    }
  }
  next();
}

export function requestTimeout(timeoutMs: number = 30000) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const timer = setTimeout(() => {
      if (!res.headersSent) {
        next(DomainErrors.requestTimeout());
      }
    }, timeoutMs);

    res.on('finish', () => clearTimeout(timer));
    res.on('close', () => clearTimeout(timer));
    next();
  };
}
