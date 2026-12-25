import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  createAuthMiddleware,
  createRouterTokenMiddleware,
  ensureInitialAdmin,
} from './auth.js';
import { createAuthRouter, createDashboardRouter } from './routes/dashboard.js';
import { createMikrotikRouter } from './routes/mikrotik.js';
import { createSseHub } from './sse.js';

export function createApp({ config, db, publicDir }) {
  ensureInitialAdmin(db, config);

  const app = express();
  const sse = createSseHub();
  const requireAuth = createAuthMiddleware(config);
  const requireRouterToken = createRouterTokenMiddleware(config);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, ts: Date.now() });
  });

  app.use('/api/auth', createAuthRouter({ db, config, requireAuth }));
  app.use(
    '/api/mikrotik',
    createMikrotikRouter({ db, sse, config, requireRouterToken }),
  );
  app.use('/api', createDashboardRouter({ db, sse, config, requireAuth }));

  const resolvedPublicDir = publicDir ? path.resolve(publicDir) : null;
  if (resolvedPublicDir && fs.existsSync(resolvedPublicDir)) {
    app.use(express.static(resolvedPublicDir, { index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      return res.sendFile(path.join(resolvedPublicDir, 'index.html'));
    });
  }

  app.use((err, req, res, _next) => {
    console.error('[server error]', err);
    res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
  });

  return { app, sse };
}
