import express from 'express';

function parseCompactSecrets(secretsCsv) {
  if (typeof secretsCsv !== 'string' || !secretsCsv.trim()) return [];
  return secretsCsv
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((entry) => {
      const [username, profile = '', comment = ''] = entry.split('|');
      return {
        username: (username || '').trim(),
        profile: profile.trim(),
        comment: comment.trim(),
      };
    })
    .filter((item) => item.username);
}

function parseCompactActive(activeCsv) {
  if (typeof activeCsv !== 'string' || !activeCsv.trim()) return [];
  return activeCsv
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((entry) => {
      const [username, ip = '', uptime = ''] = entry.split('|');
      return {
        username: (username || '').trim(),
        ip: ip.trim(),
        uptime: uptime.trim(),
      };
    })
    .filter((item) => item.username);
}

export function buildDashboardSnapshot(db, config) {
  const router = db.getRouter();
  const customers = db.listCustomers();
  const summary = db.getSummary();
  const events = db.listEvents(40);
  const nodes = db.listNodes();

  const now = Date.now();
  const staleMs = config.routerStaleSeconds * 1000;
  const isStale =
    !router?.last_heartbeat_at || now - router.last_heartbeat_at > staleMs;

  return {
    serverTime: now,
    router: router
      ? {
          ...router,
          isStale,
          staleSeconds: Math.floor((now - (router.last_heartbeat_at || now)) / 1000),
        }
      : {
          id: 'main',
          name: 'MikroTik',
          version: '',
          uptime: '',
          cpu_load: null,
          free_ram_mb: null,
          total_ram_mb: null,
          active_count: summary.online,
          secret_count: summary.total,
          last_heartbeat_at: null,
          isStale: true,
          staleSeconds: null,
        },
    summary,
    customers,
    events,
    nodes,
  };
}

export function createMikrotikRouter({ db, sse, config, requireRouterToken }) {
  const router = express.Router();

  router.use(requireRouterToken);

  router.post('/event', (req, res) => {
    const body = req.body || {};
    const username = String(body.username || body.secret || '').trim();
    if (!username) {
      return res.status(400).json({ error: 'Field username or secret is required' });
    }

    const rawStatus = String(body.status || '').trim().toLowerCase();
    let status;
    if (rawStatus === 'online' || rawStatus === 'up') {
      status = 'online';
    } else if (rawStatus === 'offline' || rawStatus === 'down') {
      status = 'offline';
    } else {
      return res.status(400).json({ error: 'Field status must be online/up or offline/down' });
    }

    const result = db.applyCustomerEvent({
      username,
      status,
      ip: String(body.ip || '').trim(),
      uptime: String(body.uptime || '').trim(),
      profile: String(body.profile || '').trim(),
      comment: String(body.comment || '').trim(),
      source: 'ppp_hook',
    });

    sse.broadcast('dashboard_update', buildDashboardSnapshot(db, config));

    return res.json({
      ok: true,
      changed: result.changed,
      customer: result.customer,
    });
  });

  router.post('/sync', (req, res) => {
    const body = req.body || {};
    const routerPayload = body.router || {
      name: body.name,
      version: body.version,
      uptime: body.uptime,
      cpu: body.cpu,
      freeRamMb: body.freeRamMb,
      totalRamMb: body.totalRamMb,
    };

    const secrets = Array.isArray(body.secrets)
      ? body.secrets
      : typeof body.secretsCsv === 'string'
        ? parseCompactSecrets(body.secretsCsv)
        : null;

    const active = Array.isArray(body.active)
      ? body.active
      : typeof body.activeCsv === 'string'
        ? parseCompactActive(body.activeCsv)
        : [];

    const summary = db.applyRouterSync({
      router: routerPayload,
      secrets,
      active,
    });

    sse.broadcast('dashboard_update', buildDashboardSnapshot(db, config));

    return res.json({
      ok: true,
      ...summary,
    });
  });

  return router;
}
