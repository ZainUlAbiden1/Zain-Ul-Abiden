import { PrismaClient } from '@prisma/client';
import { UserQuota } from '../../domain/entities/user-quota';
import type { IUserQuotaRepository } from '../../domain/repositories/user-quota-repository.interface';
import { logger } from '../../../../shared/infrastructure/logging/logger';

const log = logger.child({ repository: 'PrismaUserQuotaRepository' });

export class PrismaUserQuotaRepository implements IUserQuotaRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Finds or creates the monthly usage quota record for the current month.
   *
   * @param userId - The ID of the user whose quota to find or create
   * @returns The user's monthly quota
   */
  async findOrCreateForCurrentMonth(userId: string): Promise<UserQuota> {
    try {
      const now = new Date();
      const month = now.getMonth() + 1; // 1-based
      const year = now.getFullYear();

      const quotaRecord = await this.prisma.monthlyUsage.upsert({
        where: {
          userId_month_year: { userId, month, year },
        },
        create: {
          userId,
          month,
          year,
          freeMessagesUsed: 0,
        },
        update: {},
      });

      return UserQuota.create(quotaRecord.id, {
        userId: quotaRecord.userId,
        month: quotaRecord.month,
        year: quotaRecord.year,
        freeMessagesUsed: quotaRecord.freeMessagesUsed,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to find or create monthly quota', { userId, error: errorMessage });
      throw error;
    }
  }

  /**
   * Saves an updated user quota record to the database.
   *
   * @param quota - The user quota entity to save
   * @returns The persisted user quota
   */
  async save(quota: UserQuota): Promise<UserQuota> {
    try {
      const quotaRecord = await this.prisma.monthlyUsage.update({
        where: { id: quota.id },
        data: {
          freeMessagesUsed: quota.freeMessagesUsed,
        },
      });

      return UserQuota.create(quotaRecord.id, {
        userId: quotaRecord.userId,
        month: quotaRecord.month,
        year: quotaRecord.year,
        freeMessagesUsed: quotaRecord.freeMessagesUsed,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      log.error('Failed to save user quota', { quotaId: quota.id, error: errorMessage });
      throw error;
    }
  }
}
