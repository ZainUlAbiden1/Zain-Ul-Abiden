export enum ErrorCode {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
  NOT_FOUND = 'NOT_FOUND',
  QUOTA_EXCEEDED = 'QUOTA_EXCEEDED',
  SUBSCRIPTION_REQUIRED = 'SUBSCRIPTION_REQUIRED',
  SUBSCRIPTION_INACTIVE = 'SUBSCRIPTION_INACTIVE',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  RATE_LIMITED = 'RATE_LIMITED',
  CONFLICT = 'CONFLICT',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  NONCE_INVALID = 'NONCE_INVALID',
  REQUEST_TIMEOUT = 'REQUEST_TIMEOUT',
}

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(code: ErrorCode, message: string, statusCode: number, details?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }

  public toJSON(): Record<string, unknown> {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.details && { details: this.details }),
      },
    };
  }
}

// Factory functions
export class DomainErrors {
  static validationError(message: string, details?: Record<string, unknown>): AppError {
    return new AppError(ErrorCode.VALIDATION_ERROR, message, 400, details);
  }
  static unauthorized(message = 'Authentication required'): AppError {
    return new AppError(ErrorCode.UNAUTHORIZED, message, 401);
  }
  static forbidden(message = 'Access denied'): AppError {
    return new AppError(ErrorCode.FORBIDDEN, message, 403);
  }
  static notFound(message = 'Resource not found'): AppError {
    return new AppError(ErrorCode.NOT_FOUND, message, 404);
  }
  static quotaExceeded(message = 'Message quota exceeded'): AppError {
    return new AppError(ErrorCode.QUOTA_EXCEEDED, message, 429);
  }
  static subscriptionRequired(message = 'Active subscription required'): AppError {
    return new AppError(ErrorCode.SUBSCRIPTION_REQUIRED, message, 402);
  }
  static subscriptionInactive(message = 'Subscription is inactive'): AppError {
    return new AppError(ErrorCode.SUBSCRIPTION_INACTIVE, message, 403);
  }
  static paymentFailed(message = 'Payment processing failed'): AppError {
    return new AppError(ErrorCode.PAYMENT_FAILED, message, 402);
  }
  static rateLimited(message = 'Too many requests'): AppError {
    return new AppError(ErrorCode.RATE_LIMITED, message, 429);
  }
  static conflict(message: string): AppError {
    return new AppError(ErrorCode.CONFLICT, message, 409);
  }
  static internal(message = 'Internal server error'): AppError {
    return new AppError(ErrorCode.INTERNAL_ERROR, message, 500);
  }
  static nonceInvalid(message = 'Invalid or reused nonce'): AppError {
    return new AppError(ErrorCode.NONCE_INVALID, message, 401);
  }
  static requestTimeout(message = 'Request timeout'): AppError {
    return new AppError(ErrorCode.REQUEST_TIMEOUT, message, 408);
  }
}
