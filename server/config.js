import 'dotenv/config';

/**
 * Load and normalize runtime configuration from environment variables.
 * @param {Record<string, string | undefined>} env
 */
export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const port = Number(env.PORT || 3000);
  const routerStaleSeconds = Number(env.ROUTER_STALE_SECONDS || 150);
  const sessionTtlDays = Number(env.SESSION_TTL_DAYS || 365);

  return {
    nodeEnv,
    isProd: nodeEnv === 'production',
    port: Number.isFinite(port) && port > 0 ? port : 3000,
    dbPath: env.DB_PATH || './data/rtrw.db',
    sessionSecret: env.SESSION_SECRET || 'dev-only-session-secret-change-me-32chars',
    sessionTtlDays:
      Number.isFinite(sessionTtlDays) && sessionTtlDays >= 1 ? sessionTtlDays : 365,
    routerToken: env.ROUTER_TOKEN || 'dev-router-token-change-me',
    adminUsername: env.ADMIN_USERNAME || 'admin',
    adminPassword: env.ADMIN_PASSWORD || 'admin12345',
    routerStaleSeconds:
      Number.isFinite(routerStaleSeconds) && routerStaleSeconds >= 30
        ? routerStaleSeconds
        : 150,
    cookieSecure: String(env.COOKIE_SECURE || 'false').toLowerCase() === 'true',
  };
}
