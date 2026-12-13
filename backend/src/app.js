import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import env from './config/env.js';
import routes from './routes/index.js';
import notFound from './middleware/notFound.js';
import errorHandler from './middleware/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Resolve project root (/collecte) and frontend paths.
const projectRoot = path.resolve(__dirname, '..', '..');
const frontendDist = path.resolve(projectRoot, env.frontendDistPath);
const frontendSrc = path.resolve(projectRoot, 'frontend/src');

// When deployed behind a reverse proxy (Nginx, Render, etc.)
if (env.nodeEnv === 'production') {
  app.set('trust proxy', 1);
}

// Security headers. CSP is relaxed for now; tighten once the frontend is fully built.
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  }),
);

if (env.corsOrigins.length > 0) {
  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
    }),
  );
}

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Basic rate limiting for API routes (tuned more tightly for auth in Phase 2).
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

// Serve frontend source modules (js) and the public PWA shell.
app.use('/js', express.static(path.join(frontendSrc, 'js')));
app.use('/shared', express.static(path.join(projectRoot, 'shared')));
app.use(express.static(frontendDist));

// API routes live under /api. A bare /api request returns a small index.
app.get('/api', (req, res) => {
  res.json({
    name: env.appName,
    status: 'ok',
    message: 'Collecte API. See /api/health for service status.',
  });
});
app.use('/api', routes);

// SPA fallback: any non-API GET route serves the frontend.
// Skip paths with file extensions so missing assets return 404 (not index.html).
app.get(/^\/(?!api).*/, (req, res, next) => {
  if (req.method !== 'GET') return next();
  if (path.extname(req.path)) return next();
  res.sendFile(path.join(frontendDist, 'index.html'), (err) => {
    if (err) next();
  });
});

app.use(notFound);
app.use(errorHandler);

export default app;
