import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

export async function connectDB(uri = env.MONGODB_URI) {
  mongoose.set('strictQuery', true);
  try {
    await mongoose.connect(uri, {
      autoIndex: !env.isProduction,
      serverSelectionTimeoutMS: 8000,
      socketTimeoutMS: 45000,
      maxPoolSize: 20,
      minPoolSize: 2,
      maxIdleTimeMS: 30000
    });
    logger.info('MongoDB connected', { host: mongoose.connection.host, db: mongoose.connection.name });
  } catch (error) {
    logger.error('MongoDB connection failed', { error: error.message });
    throw error;
  }
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
