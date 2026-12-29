import express from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { generalLimiter } from './middleware/rateLimiters.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { AppError } from './utils/AppError.js';
import { sanitizeRequest } from './utils/sanitize.js';

import authRoutes from './routes/authRoutes.js';
import adminAuthRoutes from './routes/adminAuthRoutes.js';
import catalogRoutes from './routes/catalogRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import cartRoutes from './routes/cartRoutes.js';
import checkoutRoutes from './routes/checkoutRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import shipmentRoutes from './routes/shipmentRoutes.js';
import supplierRoutes from './routes/supplierRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import adminOpsRoutes from './routes/adminOpsRoutes.js';
import webhookRoutes from './webhooks/webhookRoutes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' }
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOriginList.includes(origin)) {
          return callback(null, true);
        }
        return callback(new AppError(`CORS blocked origin: ${origin}`, 403, 'CORS_BLOCKED'));
      },
      credentials: true
    })
  );

  // Webhooks mounted before express.json() so Razorpay receives raw buffer
  app.use('/api/v1/webhooks', webhookRoutes);

  app.use(compression({ threshold: 1024 }));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser());
  app.use(sanitizeRequest);
  app.use(generalLimiter);

  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      if (env.NODE_ENV !== 'test') {
        logger.info(`${req.method} ${req.originalUrl}`, {
          status: res.statusCode,
          durationMs: Date.now() - start
        });
      }
    });
    next();
  });

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      service: 'astar-perfumes-api',
      timezone: env.TZ,
      integrations: {
        razorpayConfigured: env.isRazorpayConfigured,
        razorpayMode: env.RAZORPAY_MODE,
        shippingProvider: env.activeShippingProvider,
        shippingConfigured: env.isShippingConfigured,
        ilogisticsConfigured: env.isIlogisticsConfigured,
        shipmozoConfigured: env.isShipmozoConfigured,
        shiprocketConfigured: env.isShiprocketConfigured,
        whatsappConfigured: env.isWhatsAppConfigured,
        smtpConfigured: env.isSmtpConfigured,
        googleOAuthConfigured: env.isGoogleOAuthConfigured,
        cloudinaryConfigured: env.isCloudinaryConfigured
      },
      timestamp: new Date().toISOString()
    });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/admin-auth', adminAuthRoutes);
  app.use('/api/v1', catalogRoutes);
  app.use('/api/v1/inventory', inventoryRoutes);
  app.use('/api/v1', cartRoutes);
  app.use('/api/v1/checkout', checkoutRoutes);
  app.use('/api/v1/orders', orderRoutes);
  app.use('/api/v1/shipments', shipmentRoutes);
  app.use('/api/v1', supplierRoutes);
  app.use('/api/v1/reports', reportRoutes);
  app.use('/api/v1/ops', adminOpsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
