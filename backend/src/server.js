import app from './app.js';
import env from './config/env.js';
import sequelize from './database/sequelize.js';

async function start() {
  try {
    await sequelize.authenticate();
    console.log(`[db] Connected to MySQL ${env.db.name}@${env.db.host}:${env.db.port}`);
  } catch (err) {
    // The server still starts so the health endpoint can report the issue.
    // In production you may want to fail hard instead.
    console.error('[db] Connection failed:', err.message);
  }

  const server = app.listen(env.port, () => {
    console.log(`[server] ${env.appName} listening on http://localhost:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = (signal) => {
    console.log(`[server] ${signal} received, shutting down...`);
    server.close(async () => {
      try {
        await sequelize.close();
        console.log('[db] Connection closed');
      } finally {
        process.exit(0);
      }
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
