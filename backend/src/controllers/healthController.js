import sequelize from '../database/sequelize.js';
import env from '../config/env.js';

export async function getHealth(req, res) {
  let db = { status: 'unknown' };

  try {
    await sequelize.authenticate();
    db = { status: 'ok' };
  } catch (err) {
    db = { status: 'error', message: err.message };
  }

  const statusCode = db.status === 'ok' ? 200 : 503;

  res.status(statusCode).json({
    status: db.status === 'ok' ? 'ok' : 'degraded',
    app: env.appName,
    env: env.nodeEnv,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    database: db,
  });
}
