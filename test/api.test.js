import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../server/app.js';
import { createSessionToken } from '../server/auth.js';
import { loadConfig } from '../server/config.js';
import { createDatabase } from '../server/db.js';

async function startTestServer() {
  const config = loadConfig({
    NODE_ENV: 'test',
    SESSION_SECRET: 'test-session-secret-0123456789abcdef',
    ROUTER_TOKEN: 'test-router-token-secret',
    ADMIN_USERNAME: 'admin',
    ADMIN_PASSWORD: 'secret-password',
    ROUTER_STALE_SECONDS: '120',
    COOKIE_SECURE: 'false',
  });

  const db = createDatabase(':memory:');
  const { app, sse } = createApp({ config, db, publicDir: null });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    db,
    close: async () => {
      sse.closeAll();
      await new Promise((resolve) => server.close(resolve));
      db.close();
    },
  };
}

test('rejects mikrotik requests without valid X-Router-Token', async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/api/mikrotik/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: 'tika', status: 'online' }),
    });
    assert.equal(res.status, 401);

    const badTokenRes = await fetch(`${ctx.baseUrl}/api/mikrotik/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Router-Token': 'wrong-token',
      },
      body: JSON.stringify({ router: { name: 'MikroTik' } }),
    });
    assert.equal(badTokenRes.status, 401);
  } finally {
    await ctx.close();
  }
});

test('syncs RouterOS v6 compact payload, tracks online/offline events, and secures dashboard', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Dashboard requires login
    const unauthDash = await fetch(`${ctx.baseUrl}/api/dashboard`);
    assert.equal(unauthDash.status, 401);

    // 2. MikroTik scheduler sends initial sync (2 secrets, 1 active, 1 offline)
    const syncRes = await fetch(`${ctx.baseUrl}/api/mikrotik/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Router-Token': 'test-router-token-secret',
      },
      body: JSON.stringify({
        router: {
          name: 'MikroTik',
          version: '6.49.23 (stable)',
          uptime: '04:11:54',
          cpu: 62,
          freeRamMb: 40,
          totalRamMb: 128,
        },
        secretsCsv: 'tika|default;barito|default',
        activeCsv: 'tika|192.168.50.19|04:11:12',
      }),
    });
    assert.equal(syncRes.status, 200);
    const syncBody = await syncRes.json();
    assert.equal(syncBody.onlineCount, 1);
    assert.equal(syncBody.offlineCount, 1);
    assert.equal(syncBody.totalCount, 2);

    // 3. PPP on-down hook marks tika offline immediately
    const downRes = await fetch(`${ctx.baseUrl}/api/mikrotik/event`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Router-Token': 'test-router-token-secret',
      },
      body: JSON.stringify({
        secret: 'tika',
        status: 'offline',
        ip: '192.168.50.19',
      }),
    });
    assert.equal(downRes.status, 200);
    const downBody = await downRes.json();
    assert.equal(downBody.changed, true);
    assert.equal(downBody.customer.status, 'offline');

    // 4. Login as admin and verify dashboard & customer metadata update
    const loginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'secret-password' }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers.get('set-cookie').split(';')[0];

    const dashRes = await fetch(`${ctx.baseUrl}/api/dashboard`, {
      headers: { Cookie: cookie },
    });
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();

    assert.equal(dash.router.cpu_load, 62);
    assert.equal(dash.router.free_ram_mb, 40);
    assert.equal(dash.router.isStale, false);
    assert.equal(dash.summary.offline, 2);
    assert.equal(dash.summary.online, 0);

    // Create ODP node and link customer with coordinates (Phase 3 readiness)
    const nodeRes = await fetch(`${ctx.baseUrl}/api/nodes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({ name: 'ODP-RT01', type: 'ODP', lat: -7.1234, lng: 110.5678 }),
    });
    assert.equal(nodeRes.status, 201);
    const { node } = await nodeRes.json();

    const tika = dash.customers.find((c) => c.username === 'tika');
    const patchRes = await fetch(`${ctx.baseUrl}/api/customers/${tika.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        display_name: 'Bu Tika RT 01',
        node_id: node.id,
        lat: -7.1235,
        lng: 110.5679,
      }),
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.customer.display_name, 'Bu Tika RT 01');
    assert.equal(patched.customer.node_name, 'ODP-RT01');
  } finally {
    await ctx.close();
  }
});

test('issues persistent 365-day cookie by default and renews stale remembered sessions', async () => {
  const ctx = await startTestServer();
  try {
    const persistentLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'secret-password', remember: true }),
    });
    assert.equal(persistentLogin.status, 200);
    const persistentCookieHeader = persistentLogin.headers.get('set-cookie');
    assert.match(persistentCookieHeader, /Max-Age=31536000/);
    assert.match(persistentCookieHeader, /Expires=/);

    const shortLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'secret-password', remember: false }),
    });
    assert.equal(shortLogin.status, 200);
    const shortCookieHeader = shortLogin.headers.get('set-cookie');
    assert.match(shortCookieHeader, /Max-Age=86400/);

    // Simulate a remembered token issued 2 days ago -> should trigger sliding renewal
    const twoDaysAgo = Date.now() - 2 * 24 * 60 * 60 * 1000;
    const oldToken = createSessionToken(
      { id: 1, username: 'admin', role: 'admin' },
      'test-session-secret-0123456789abcdef',
      { remember: true, ttlDays: 365, now: twoDaysAgo },
    );
    const meRes = await fetch(`${ctx.baseUrl}/api/auth/me`, {
      headers: { Cookie: `rtrw_session=${encodeURIComponent(oldToken)}` },
    });
    assert.equal(meRes.status, 200);
    const renewedCookie = meRes.headers.get('set-cookie');
    assert.ok(renewedCookie, 'expected sliding Set-Cookie renewal header');
    assert.match(renewedCookie, /Max-Age=31536000/);
  } finally {
    await ctx.close();
  }
});
