import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { startBackgroundJobs } from './jobs/shipmentRetryJob.js';

async function connectWithDevRetry() {
  while (true) {
    try {
      await connectDB();
      return;
    } catch (err) {
      if (env.isProduction) {
        throw err;
      }
      logger.warn('MongoDB unavailable — retrying connection in 10s (whitelist your IP in MongoDB Atlas Network Access if using Atlas).');
      await new Promise((resolve) => setTimeout(resolve, 10000));
    }
  }
}

async function bootstrap() {
  await connectWithDevRetry();
  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`Astar Perfumes API running on port ${env.PORT} (${env.NODE_ENV}) [TZ=${env.TZ}]`);
  });

  const jobHandle = startBackgroundJobs();

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    if (jobHandle?.stop) jobHandle.stop();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Failed to start backend server', { error: err.message });
  process.exit(1);
});
