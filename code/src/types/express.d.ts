import 'express-serve-static-core';

declare module 'express-serve-static-core' {
  interface Request {
    requestId?: string;
    startTime?: number;
    userId?: string;
    userRole?: string;
    userEmail?: string;
  }
}
