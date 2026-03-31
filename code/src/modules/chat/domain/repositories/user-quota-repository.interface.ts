import { UserQuota } from '../entities/user-quota';

export interface IUserQuotaRepository {
  findOrCreateForCurrentMonth(userId: string): Promise<UserQuota>;
  save(quota: UserQuota): Promise<UserQuota>;
}
