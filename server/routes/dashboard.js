import express from 'express';
import {
  buildSessionCookie,
  clearSessionCookie,
  createSessionToken,
  getSessionTtlMs,
  verifyPassword,
} from '../auth.js';
import { buildDashboardSnapshot } from './mikrotik.js';

export function createAuthRouter({ db, config, requireAuth }) {
  const router = express.Router();

  router.post('/login', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const remember = req.body?.remember !== false;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username dan password wajib diisi.' });
    }

    const user = db.getUserByUsername(username);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Username atau password salah.' });
    }

    const ttlDays = config.sessionTtlDays || 365;
    const token = createSessionToken(user, config.sessionSecret, { remember, ttlDays });
    const maxAgeSec = Math.floor(getSessionTtlMs({ remember, ttlDays }) / 1000);
    res.setHeader(
      'Set-Cookie',
      buildSessionCookie(token, { secure: config.cookieSecure, maxAgeSec }),
    );
    return res.json({
      ok: true,
      user: { id: user.id, username: user.username, role: user.role },
    });
  });

  router.post('/logout', (req, res) => {
    res.setHeader('Set-Cookie', clearSessionCookie({ secure: config.cookieSecure }));
    return res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req, res) => {
    return res.json({
      user: {
        id: req.user.sub,
        username: req.user.username,
        role: req.user.role,
      },
    });
  });

  return router;
}

export function createDashboardRouter({ db, sse, config, requireAuth }) {
  const router = express.Router();

  router.use(requireAuth);

  router.get('/dashboard', (req, res) => {
    return res.json(buildDashboardSnapshot(db, config));
  });

  router.get('/events', (req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
    return res.json({ events: db.listEvents(limit) });
  });

  router.get('/events/stream', (req, res) => {
    sse.addClient(res);
  });

  router.patch('/customers/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID pelanggan tidak valid.' });
    }

    const body = req.body || {};
    const parseCoord = (val) => {
      if (val === '' || val === null || val === undefined) return null;
      const num = Number(val);
      return Number.isFinite(num) ? num : undefined;
    };

    const lat = body.lat !== undefined ? parseCoord(body.lat) : undefined;
    const lng = body.lng !== undefined ? parseCoord(body.lng) : undefined;
    if (lat === undefined && body.lat !== undefined) {
      return res.status(400).json({ error: 'Format latitude tidak valid.' });
    }
    if (lng === undefined && body.lng !== undefined) {
      return res.status(400).json({ error: 'Format longitude tidak valid.' });
    }

    const nodeId =
      body.node_id === '' || body.node_id === null
        ? null
        : body.node_id !== undefined
          ? Number(body.node_id)
          : undefined;

    const updated = db.updateCustomerMeta(id, {
      display_name:
        body.display_name !== undefined ? String(body.display_name).trim() : undefined,
      address: body.address !== undefined ? String(body.address).trim() : undefined,
      phone: body.phone !== undefined ? String(body.phone).trim() : undefined,
      notes: body.notes !== undefined ? String(body.notes).trim() : undefined,
      node_id: nodeId,
      lat,
      lng,
    });

    if (!updated) {
      return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    }

    sse.broadcast('dashboard_update', buildDashboardSnapshot(db, config));
    return res.json({ ok: true, customer: updated });
  });

  router.get('/nodes', (req, res) => {
    return res.json({ nodes: db.listNodes() });
  });

  router.post('/nodes', (req, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Nama node/ODP wajib diisi.' });
    }

    try {
      const node = db.createNode({
        name,
        type: String(req.body?.type || 'ODP').trim() || 'ODP',
        lat: req.body?.lat !== undefined && req.body?.lat !== '' ? Number(req.body.lat) : null,
        lng: req.body?.lng !== undefined && req.body?.lng !== '' ? Number(req.body.lng) : null,
        notes: String(req.body?.notes || '').trim(),
      });
      sse.broadcast('dashboard_update', buildDashboardSnapshot(db, config));
      return res.status(201).json({ ok: true, node });
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) {
        return res.status(409).json({ error: 'Nama node/ODP sudah terdaftar.' });
      }
      throw err;
    }
  });

  return router;
}
