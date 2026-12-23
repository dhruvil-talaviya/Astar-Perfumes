import { logger } from '../config/logger.js';
import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`
  });
}

export function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || err.status || 500;
  let code = err.code || 'INTERNAL_ERROR';
  const gatewayMessage =
    typeof err?.error?.description === 'string' && err.error.description.trim()
      ? err.error.description.trim()
      : typeof err?.description === 'string' && err.description.trim()
        ? err.description.trim()
        : '';
  let message = err.message || gatewayMessage || 'Internal Server Error';
  let details = err.details || null;

  if (!err.message && statusCode === 429) {
    code = 'GATEWAY_RATE_LIMITED';
    message = 'Payment gateway is temporarily busy. Please try again in a moment.';
  } else if (!err.message && err?.error?.code && code === 'INTERNAL_ERROR') {
    code = String(err.error.code);
  }

  if (err.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = `Invalid identifier for field "${err.path}"`;
  } else if (err.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_KEY';
    const fields = Object.keys(err.keyPattern || {});
    message = `Duplicate value for ${fields.join(', ') || 'unique field'}`;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed';
    details = Object.values(err.errors || {}).map((e) => ({ field: e.path, message: e.message }));
  }

  if (statusCode >= 500) {
    logger.error('Unhandled API error', {
      path: req.originalUrl,
      method: req.method,
      statusCode,
      code,
      message: err.message,
      ...(details ? { details } : {}),
      stack: err.stack
    });
  }

  res.status(statusCode).json({
    success: false,
    code,
    message,
    ...(details ? { details } : {}),
    ...(!env.isProduction && statusCode >= 500 ? { stack: err.stack } : {})
  });
}
