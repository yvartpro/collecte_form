import env from '../config/env.js';

/**
 * Centralized error handler. Keeps responses consistent and avoids leaking
 * internal details in production.
 */
export default function errorHandler(err, req, res, _next) {
  const status = err.statusCode || err.status || 500;
  const isServerError = status >= 500;

  if (env.nodeEnv !== 'test') {
    // Minimal logging; a real logger can replace this later.
    console.error('[error]', {
      status,
      message: err.message,
      name: err.name,
      ...(isServerError ? { stack: err.stack } : {}),
    });
  }

  const payload = {
    error: {
      message: isServerError && env.nodeEnv === 'production'
        ? 'Internal server error'
        : err.message || 'Internal server error',
    },
  };

  if (err.details) {
    payload.error.details = err.details;
  }

  res.status(status).json(payload);
}
