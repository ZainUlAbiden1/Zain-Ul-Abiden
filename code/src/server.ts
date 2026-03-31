import dotenv from 'dotenv';
dotenv.config();

import { createApp } from './app';
import { config } from './shared/infrastructure/config';
import { prisma } from './shared/infrastructure/database/prisma-client';
import { logger } from './shared/infrastructure/logging/logger';

const log = logger.child({ module: 'bootstrap' });

async function bootstrap(): Promise<void> {
  try {
    await prisma.$connect();
    log.info('Database connected successfully');

    const app = createApp();

    app.listen(config.port, () => {
      log.info(`Server running on port ${config.port} in ${config.nodeEnv} mode`);
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    log.error('Failed to start server', { error: errorMessage });
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  log.info('SIGTERM received. Shutting down gracefully...');
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  log.info('SIGINT received. Shutting down gracefully...');
  await prisma.$disconnect();
  process.exit(0);
});

void bootstrap();
