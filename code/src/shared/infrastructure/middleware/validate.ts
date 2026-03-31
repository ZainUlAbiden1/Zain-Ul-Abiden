import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { DomainErrors } from '../../errors/app-error';

export function validate(schema: z.ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const parsed = schema.parse({
        body: req.body,
        query: req.query,
        params: req.params,
      }) as { body?: unknown; query?: unknown; params?: unknown };
      if (parsed.body !== undefined) req.body = parsed.body;
      if (parsed.query !== undefined) req.query = parsed.query as typeof req.query;
      if (parsed.params !== undefined) req.params = parsed.params as typeof req.params;
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const details = error.issues.map((e: z.ZodIssue) => ({
          field: e.path.join('.'),
          message: e.message,
        }));
        next(DomainErrors.validationError('Request validation failed', { errors: details }));
        return;
      }
      next(error);
    }
  };
}
