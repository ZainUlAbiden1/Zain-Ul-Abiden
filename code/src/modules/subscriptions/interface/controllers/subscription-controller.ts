import { Response, NextFunction, Router } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../../../../shared/types/authenticated-request';
import {
  SubscriptionService,
  SubscriptionNotFoundError,
  SubscriptionAccessDeniedError,
  InvalidSubscriptionError,
} from '../../domain/services/subscription-service';
import { BillingService } from '../../domain/services/billing-service';
import { validate } from '../../../../shared/infrastructure/middleware/validate';
import { requireRole } from '../../../../shared/infrastructure/middleware/auth';
import { DomainErrors } from '../../../../shared/errors/app-error';
import type { Subscription } from '../../domain/entities/subscription';

const createSubscriptionSchema = z.object({
  body: z.object({
    tier: z.enum(['Basic', 'Pro', 'Enterprise']),
    billingCycle: z.enum(['Monthly', 'Yearly']),
    autoRenew: z.boolean().default(true),
  }).strict(),
  query: z.object({}).strict(),
  params: z.object({}).strict(),
});

const cancelSubscriptionSchema = z.object({
  body: z.object({}).strict().optional(),
  query: z.object({}).strict(),
  params: z.object({
    id: z.string().uuid(),
  }).strict(),
});

const getSubscriptionSchema = z.object({
  body: z.object({}).strict().optional(),
  query: z.object({}).strict(),
  params: z.object({
    id: z.string().uuid(),
  }).strict(),
});

const updateAutoRenewSchema = z.object({
  body: z.object({
    autoRenew: z.boolean(),
  }).strict(),
  query: z.object({}).strict(),
  params: z.object({
    id: z.string().uuid(),
  }).strict(),
});

function getParamId(req: AuthenticatedRequest): string {
  const paramId = req.params.id;
  return Array.isArray(paramId) ? paramId[0] : paramId;
}

function formatSubscription(subscription: Subscription): Record<string, unknown> {
  return {
    id: subscription.id,
    userId: subscription.userId,
    tier: subscription.tier,
    billingCycle: subscription.billingCycle,
    maxMessages: subscription.maxMessages,
    remainingMessages: subscription.remainingMessages,
    price: subscription.price,
    startDate: subscription.startDate.toISOString(),
    endDate: subscription.endDate.toISOString(),
    renewalDate: subscription.renewalDate.toISOString(),
    autoRenew: subscription.autoRenew,
    status: subscription.status,
    isUnlimited: subscription.isUnlimited,
    createdAt: subscription.createdAt.toISOString(),
  };
}

export class SubscriptionController {
  public readonly router: Router;

  constructor(
    private readonly subscriptionService: SubscriptionService,
    private readonly billingService: BillingService,
  ) {
    this.router = Router();
    this.setupRoutes();
  }

  private setupRoutes(): void {
    this.router.post('/', validate(createSubscriptionSchema), this.create.bind(this));
    this.router.get('/', this.getMySubscriptions.bind(this));
    this.router.get('/:id', validate(getSubscriptionSchema), this.getById.bind(this));
    this.router.post('/:id/cancel', validate(cancelSubscriptionSchema), this.cancel.bind(this));
    this.router.patch('/:id/auto-renew', validate(updateAutoRenewSchema), this.updateAutoRenew.bind(this));
    this.router.post('/admin/process-renewals', requireRole('admin'), this.processRenewals.bind(this));
  }

  /**
   * Creates a new subscription for the authenticated user.
   *
   * @param req - Express request with tier, billingCycle, and autoRenew in body
   * @param res - Express response object
   * @param next - Express next function for error handling
   * @returns {void} Sends JSON response with the created subscription to the client
   */
  private async create(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const subscription = await this.subscriptionService.createSubscription({
        userId: req.userId!,
        tier: req.body.tier,
        billingCycle: req.body.billingCycle,
        autoRenew: req.body.autoRenew,
      });
      res.status(201).json({ data: formatSubscription(subscription) });
    } catch (error) {
      if (error instanceof InvalidSubscriptionError) {
        next(DomainErrors.validationError(error.message));
      } else {
        next(error);
      }
    }
  }

  /**
   * Retrieves all subscriptions for the authenticated user.
   *
   * @param req - Express request with authenticated user context
   * @param res - Express response object
   * @param next - Express next function for error handling
   * @returns {void} Sends JSON response with user subscriptions to the client
   */
  private async getMySubscriptions(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const userSubscriptions = await this.subscriptionService.getUserSubscriptions(
        req.userId!,
        req.userId!,
        req.userRole!,
      );
      res.json({ data: userSubscriptions.map(formatSubscription) });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Retrieves a specific subscription by ID.
   *
   * @param req - Express request with subscription ID in params
   * @param res - Express response object
   * @param next - Express next function for error handling
   * @returns {void} Sends JSON response with the subscription to the client
   */
  private async getById(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const subscription = await this.subscriptionService.getSubscription(
        getParamId(req),
        req.userId!,
        req.userRole!,
      );
      res.json({ data: formatSubscription(subscription) });
    } catch (error) {
      if (error instanceof SubscriptionNotFoundError) {
        next(DomainErrors.notFound(error.message));
      } else if (error instanceof SubscriptionAccessDeniedError) {
        next(DomainErrors.forbidden(error.message));
      } else {
        next(error);
      }
    }
  }

  /**
   * Cancels a subscription by ID.
   *
   * @param req - Express request with subscription ID in params
   * @param res - Express response object
   * @param next - Express next function for error handling
   * @returns {void} Sends JSON response with the cancelled subscription to the client
   */
  private async cancel(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const cancelledSubscription = await this.subscriptionService.cancelSubscription(
        getParamId(req),
        req.userId!,
        req.userRole!,
      );
      res.json({ data: formatSubscription(cancelledSubscription) });
    } catch (error) {
      if (error instanceof SubscriptionNotFoundError) {
        next(DomainErrors.notFound(error.message));
      } else if (error instanceof SubscriptionAccessDeniedError) {
        next(DomainErrors.forbidden(error.message));
      } else {
        next(error);
      }
    }
  }

  /**
   * Updates the auto-renew setting for a subscription.
   *
   * @param req - Express request with subscription ID in params and autoRenew in body
   * @param res - Express response object
   * @param next - Express next function for error handling
   * @returns {void} Sends JSON response with the updated subscription to the client
   */
  private async updateAutoRenew(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const updatedSubscription = await this.subscriptionService.updateAutoRenew(
        getParamId(req),
        req.body.autoRenew,
        req.userId!,
        req.userRole!,
      );
      res.json({ data: formatSubscription(updatedSubscription) });
    } catch (error) {
      if (error instanceof SubscriptionNotFoundError) {
        next(DomainErrors.notFound(error.message));
      } else if (error instanceof SubscriptionAccessDeniedError) {
        next(DomainErrors.forbidden(error.message));
      } else {
        next(error);
      }
    }
  }

  /**
   * Processes all due subscription renewals (admin only).
   *
   * @param _req - Express request (unused, admin access verified by middleware)
   * @param res - Express response object
   * @param next - Express next function for error handling
   * @returns {void} Sends JSON response with renewal counts to the client
   */
  private async processRenewals(_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const renewalResult = await this.billingService.processRenewals();
      res.json({ data: renewalResult });
    } catch (error) {
      next(error);
    }
  }
}
