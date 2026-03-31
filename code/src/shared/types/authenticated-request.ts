import type { Request } from 'express';

export interface AuthenticatedRequest extends Request {
  requestId?: string;
  startTime?: number;
  userId?: string;
  userRole?: string;
  userEmail?: string;
}
