import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Initialize SQLite database and return domain-focused query helpers.
 * Includes future-ready `nodes` and coordinate columns for Phase 3 mapping.
 * @param {string} dbPath
 */
export function createDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS routers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT 'MikroTik',
      version TEXT DEFAULT '',
      uptime TEXT DEFAULT '',
      cpu_load REAL,
      free_ram_mb REAL,
      total_ram_mb REAL,
      active_count INTEGER NOT NULL DEFAULT 0,
      secret_count INTEGER NOT NULL DEFAULT 0,
      last_heartbeat_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS nodes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL DEFAULT 'ODP',
      lat REAL,
      lng REAL,
      notes TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      profile TEXT NOT NULL DEFAULT '',
      comment TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'offline',
      current_ip TEXT NOT NULL DEFAULT '',
      uptime_str TEXT NOT NULL DEFAULT '',
      last_online_at INTEGER,
      last_offline_at INTEGER,
      node_id INTEGER REFERENCES nodes(id) ON DELETE SET NULL,
      lat REAL,
      lng REAL,
      notes TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_customers_status ON customers(status);

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_username TEXT NOT NULL,
      event_type TEXT NOT NULL,
      ip TEXT NOT NULL DEFAULT '',
      duration_sec INTEGER,
      source TEXT NOT NULL DEFAULT 'ppp_hook',
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_events_created_at ON events(created_at DESC);

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at INTEGER NOT NULL
    );
  `);

  const stmtGetUserByUsername = db.prepare('SELECT * FROM users WHERE username = ?');
  const stmtCountUsers = db.prepare('SELECT COUNT(*) AS count FROM users');
  const stmtInsertUser = db.prepare(
    'INSERT INTO users (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)',
  );

  const stmtGetRouter = db.prepare('SELECT * FROM routers WHERE id = ?');
  const stmtUpsertRouter = db.prepare(`
    INSERT INTO routers (
      id, name, version, uptime, cpu_load, free_ram_mb, total_ram_mb,
      active_count, secret_count, last_heartbeat_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      version = COALESCE(NULLIF(excluded.version, ''), routers.version),
      uptime = COALESCE(NULLIF(excluded.uptime, ''), routers.uptime),
      cpu_load = COALESCE(excluded.cpu_load, routers.cpu_load),
      free_ram_mb = COALESCE(excluded.free_ram_mb, routers.free_ram_mb),
      total_ram_mb = COALESCE(excluded.total_ram_mb, routers.total_ram_mb),
      active_count = excluded.active_count,
      secret_count = excluded.secret_count,
      last_heartbeat_at = excluded.last_heartbeat_at
  `);

  const stmtGetCustomerByUsername = db.prepare('SELECT * FROM customers WHERE username = ?');
  const stmtGetCustomerById = db.prepare(`
    SELECT c.*, n.name AS node_name
    FROM customers c
    LEFT JOIN nodes n ON n.id = c.node_id
    WHERE c.id = ?
  `);
  const stmtListCustomers = db.prepare(`
    SELECT c.*, n.name AS node_name
    FROM customers c
    LEFT JOIN nodes n ON n.id = c.node_id
    ORDER BY
      CASE WHEN c.status = 'offline' THEN 0 ELSE 1 END ASC,
      COALESCE(c.last_offline_at, 0) DESC,
      c.username ASC
  `);
  const stmtCountCustomersByStatus = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'online' THEN 1 ELSE 0 END) AS online,
      SUM(CASE WHEN status = 'offline' THEN 1 ELSE 0 END) AS offline
    FROM customers
  `);

  const stmtInsertCustomer = db.prepare(`
    INSERT INTO customers (
      username, display_name, address, phone, profile, comment,
      status, current_ip, uptime_str, last_online_at, last_offline_at, updated_at
    ) VALUES (?, '', '', '', ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const stmtUpdateCustomerState = db.prepare(`
    UPDATE customers SET
      profile = COALESCE(NULLIF(?, ''), profile),
      comment = COALESCE(NULLIF(?, ''), comment),
      status = ?,
      current_ip = ?,
      uptime_str = ?,
      last_online_at = ?,
      last_offline_at = ?,
      updated_at = ?
    WHERE username = ?
  `);

  const stmtUpdateCustomerMeta = db.prepare(`
    UPDATE customers SET
      display_name = ?,
      address = ?,
      phone = ?,
      node_id = ?,
      lat = ?,
      lng = ?,
      notes = ?,
      updated_at = ?
    WHERE id = ?
  `);

  const stmtInsertEvent = db.prepare(`
    INSERT INTO events (customer_username, event_type, ip, duration_sec, source, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const stmtListEvents = db.prepare(`
    SELECT e.*, c.display_name
    FROM events e
    LEFT JOIN customers c ON c.username = e.customer_username
    ORDER BY e.created_at DESC, e.id DESC
    LIMIT ?
  `);

  const stmtListNodes = db.prepare('SELECT * FROM nodes ORDER BY name ASC');
  const stmtInsertNode = db.prepare(
    'INSERT INTO nodes (name, type, lat, lng, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  );

  function withTransaction(fn) {
    db.exec('BEGIN');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  function applyCustomerEvent({
    username,
    status,
    ip = '',
    uptime = '',
    profile = '',
    comment = '',
    source = 'ppp_hook',
    now = Date.now(),
  }) {
    const cleanUser = String(username || '').trim();
    if (!cleanUser) {
      throw new Error('Customer username is required');
    }

    const nextStatus = status === 'online' ? 'online' : 'offline';
    const existing = stmtGetCustomerByUsername.get(cleanUser);

    if (!existing) {
      const lastOnlineAt = nextStatus === 'online' ? now : null;
      const lastOfflineAt = nextStatus === 'offline' ? now : null;
      stmtInsertCustomer.run(
        cleanUser,
        profile,
        comment,
        nextStatus,
        nextStatus === 'online' ? ip : '',
        nextStatus === 'online' ? uptime : '',
        lastOnlineAt,
        lastOfflineAt,
        now,
      );
      stmtInsertEvent.run(cleanUser, nextStatus, ip, null, source, now);
      return { customer: stmtGetCustomerByUsername.get(cleanUser), changed: true };
    }

    const changed = existing.status !== nextStatus;
    let durationSec = null;
    let lastOnlineAt = existing.last_online_at;
    let lastOfflineAt = existing.last_offline_at;
    const nextIp = nextStatus === 'online' ? ip || existing.current_ip : existing.current_ip;
    const nextUptime = nextStatus === 'online' ? uptime : '';

    if (changed) {
      if (nextStatus === 'offline') {
        if (existing.last_online_at) {
          durationSec = Math.max(0, Math.floor((now - existing.last_online_at) / 1000));
        }
        lastOfflineAt = now;
      } else {
        if (existing.last_offline_at) {
          durationSec = Math.max(0, Math.floor((now - existing.last_offline_at) / 1000));
        }
        lastOnlineAt = now;
      }

      stmtInsertEvent.run(cleanUser, nextStatus, ip || existing.current_ip || '', durationSec, source, now);
    } else if (nextStatus === 'online' && !lastOnlineAt) {
      lastOnlineAt = now;
    }

    stmtUpdateCustomerState.run(
      profile,
      comment,
      nextStatus,
      nextIp,
      nextUptime,
      lastOnlineAt,
      lastOfflineAt,
      now,
      cleanUser,
    );

    return { customer: stmtGetCustomerByUsername.get(cleanUser), changed };
  }

  function refreshRouterCounts(now = Date.now()) {
    const counts = stmtCountCustomersByStatus.get();
    const router = stmtGetRouter.get('main');
    stmtUpsertRouter.run(
      'main',
      router?.name || 'MikroTik',
      router?.version || '',
      router?.uptime || '',
      router?.cpu_load ?? null,
      router?.free_ram_mb ?? null,
      router?.total_ram_mb ?? null,
      Number(counts.online || 0),
      Number(counts.total || 0),
      now,
    );
  }

  function applyRouterSync({ router = {}, secrets = null, active = [], now = Date.now() }) {
    return withTransaction(() => {
      const activeMap = new Map();
      for (const entry of active || []) {
        if (typeof entry === 'string') {
          const u = entry.trim();
          if (u) activeMap.set(u, { username: u, ip: '', uptime: '' });
        } else if (entry && entry.username) {
          const u = String(entry.username).trim();
          if (u) {
            activeMap.set(u, {
              username: u,
              ip: String(entry.ip || '').trim(),
              uptime: String(entry.uptime || '').trim(),
            });
          }
        }
      }

      const secretMap = new Map();
      if (Array.isArray(secrets)) {
        for (const item of secrets) {
          if (typeof item === 'string') {
            const u = item.trim();
            if (u) secretMap.set(u, { username: u, profile: '', comment: '' });
          } else if (item && item.username) {
            const u = String(item.username).trim();
            if (u) {
              secretMap.set(u, {
                username: u,
                profile: String(item.profile || '').trim(),
                comment: String(item.comment || '').trim(),
              });
            }
          }
        }
      }

      let changedCount = 0;

      // Update or create all known secrets / active users
      const allIncomingUsernames = new Set([...secretMap.keys(), ...activeMap.keys()]);
      for (const username of allIncomingUsernames) {
        const secretInfo = secretMap.get(username);
        const activeInfo = activeMap.get(username);
        const res = applyCustomerEvent({
          username,
          status: activeInfo ? 'online' : 'offline',
          ip: activeInfo?.ip || '',
          uptime: activeInfo?.uptime || '',
          profile: secretInfo?.profile || '',
          comment: secretInfo?.comment || '',
          source: 'sync',
          now,
        });
        if (res.changed) changedCount += 1;
      }

      // Mark existing DB customers not in activeMap as offline
      const existingCustomers = stmtListCustomers.all();
      for (const cust of existingCustomers) {
        if (!allIncomingUsernames.has(cust.username) && cust.status !== 'offline') {
          const res = applyCustomerEvent({
            username: cust.username,
            status: 'offline',
            source: 'sync',
            now,
          });
          if (res.changed) changedCount += 1;
        }
      }

      const counts = stmtCountCustomersByStatus.get();
      const totalCount = Number(counts.total || 0);
      const onlineCount = Number(counts.online || 0);

      stmtUpsertRouter.run(
        'main',
        String(router.name || 'MikroTik').trim() || 'MikroTik',
        String(router.version || '').trim(),
        String(router.uptime || '').trim(),
        router.cpu !== undefined && router.cpu !== null ? Number(router.cpu) : null,
        router.freeRamMb !== undefined && router.freeRamMb !== null ? Number(router.freeRamMb) : null,
        router.totalRamMb !== undefined && router.totalRamMb !== null ? Number(router.totalRamMb) : null,
        onlineCount,
        totalCount,
        now,
      );

      return {
        onlineCount,
        offlineCount: Number(counts.offline || 0),
        totalCount,
        changedCount,
      };
    });
  }

  return {
    db,
    getUserByUsername: (username) => stmtGetUserByUsername.get(username),
    countUsers: () => Number(stmtCountUsers.get().count || 0),
    createUser: (username, passwordHash, role = 'admin') => {
      stmtInsertUser.run(username, passwordHash, role, Date.now());
      return stmtGetUserByUsername.get(username);
    },
    getRouter: () => stmtGetRouter.get('main') || null,
    listCustomers: () => stmtListCustomers.all(),
    getCustomerById: (id) => stmtGetCustomerById.get(id) || null,
    getSummary: () => {
      const counts = stmtCountCustomersByStatus.get();
      return {
        total: Number(counts.total || 0),
        online: Number(counts.online || 0),
        offline: Number(counts.offline || 0),
      };
    },
    updateCustomerMeta: (id, fields) => {
      const existing = stmtGetCustomerById.get(id);
      if (!existing) return null;
      stmtUpdateCustomerMeta.run(
        fields.display_name ?? existing.display_name,
        fields.address ?? existing.address,
        fields.phone ?? existing.phone,
        fields.node_id !== undefined ? fields.node_id : existing.node_id,
        fields.lat !== undefined ? fields.lat : existing.lat,
        fields.lng !== undefined ? fields.lng : existing.lng,
        fields.notes ?? existing.notes,
        Date.now(),
        id,
      );
      return stmtGetCustomerById.get(id);
    },
    listEvents: (limit = 50) => stmtListEvents.all(limit),
    listNodes: () => stmtListNodes.all(),
    createNode: ({ name, type = 'ODP', lat = null, lng = null, notes = '' }) => {
      const info = stmtInsertNode.run(name, type, lat, lng, notes, Date.now());
      return db.prepare('SELECT * FROM nodes WHERE id = ?').get(info.lastInsertRowid);
    },
    applyCustomerEvent: (payload) =>
      withTransaction(() => {
        const res = applyCustomerEvent(payload);
        refreshRouterCounts(payload.now || Date.now());
        return res;
      }),
    applyRouterSync,
    close: () => db.close(),
  };
}
