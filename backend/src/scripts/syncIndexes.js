import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { logger } from '../config/logger.js';
import * as models from '../models/index.js';

async function syncAllIndexes() {
  await connectDB();
  const entries = Object.entries(models).filter(
    ([, val]) => val && typeof val.syncIndexes === 'function'
  );

  for (const [name, Model] of entries) {
    await Model.syncIndexes();
    logger.info(`Synced MongoDB indexes for ${name}`);
  }

  logger.info(`Successfully synced indexes for ${entries.length} collections.`);
  await disconnectDB();
}

syncAllIndexes().catch(async (err) => {
  logger.error('Index sync failed', { error: err.message });
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
