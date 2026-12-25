import crypto from 'node:crypto';

const COOKIE_NAME = 'rtrw_session';
const DEFAULT_TTL_DAYS = 365;
const SHORT_TTL_MS = 24 * 60 * 60 * 1000;
const RENEW_INTERVAL_MS = 24 * 60 * 60 * 1000;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function signPayload(payloadB64, secret) {
  return crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

export function getSessionTtlMs({ remember = true, ttlDays = DEFAULT_TTL_DAYS } = {}) {
  if (!remember) return SHORT_TTL_MS;
  const days = Number.isFinite(ttlDays) && ttlDays >= 1 ? ttlDays : DEFAULT_TTL_DAYS;
  return days * 24 * 60 * 60 * 1000;
}

export function createSessionToken(user, secret, { remember = true, ttlDays = DEFAULT_TTL_DAYS, now = Date.now() } = {}) {
  const ttlMs = getSessionTtlMs({ remember, ttlDays });
  const payload = {
    sub: user.id ?? user.sub,
    username: user.username,
    role: user.role,
    remember: Boolean(remember),
    iat: now,
    exp: now + ttlMs,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token, secret, now = Date.now()) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payloadB64, sig] = token.split('.');
  const expectedSig = signPayload(payloadB64, secret);

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed.exp || now > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader = '') {
  const result = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function buildSessionCookie(token, { secure = false, maxAgeSec = DEFAULT_TTL_DAYS * 24 * 3600 } = {}) {
  const safeMaxAge = Math.max(0, Math.floor(maxAgeSec));
  const expiresAt = new Date(safeMaxAge === 0 ? 0 : Date.now() + safeMaxAge * 1000).toUTCString();
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${safeMaxAge}`,
    `Expires=${expiresAt}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie({ secure = false } = {}) {
  return buildSessionCookie('', { secure, maxAgeSec: 0 });
}

export function ensureInitialAdmin(db, config) {
  if (db.countUsers() === 0) {
    db.createUser(config.adminUsername, hashPassword(config.adminPassword), 'admin');
  }
}

export function createAuthMiddleware(config) {
  return function requireAuth(req, res, next) {
    const cookies = parseCookies(req.headers.cookie || '');
    const now = Date.now();
    const session = verifySessionToken(cookies[COOKIE_NAME], config.sessionSecret, now);
    if (!session) {
      return res.status(401).json({ error: 'Sesi tidak valid atau sudah berakhir. Silakan login ulang.' });
    }

    // Sliding expiration: auto-extend remembered sessions once per 24h on activity
    const remember = session.remember !== false;
    const issuedAt = Number(session.iat || 0);
    if (remember && now - issuedAt >= RENEW_INTERVAL_MS) {
      const ttlDays = config.sessionTtlDays || DEFAULT_TTL_DAYS;
      const refreshedToken = createSessionToken(session, config.sessionSecret, {
        remember: true,
        ttlDays,
        now,
      });
      res.setHeader(
        'Set-Cookie',
        buildSessionCookie(refreshedToken, {
          secure: config.cookieSecure,
          maxAgeSec: Math.floor(getSessionTtlMs({ remember: true, ttlDays }) / 1000),
        }),
      );
    }

    req.user = session;
    next();
  };
}

export function createRouterTokenMiddleware(config) {
  return function requireRouterToken(req, res, next) {
    const headerToken = req.headers['x-router-token'];
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const incoming = String(headerToken || bearerToken || '');

    const expectedBuf = Buffer.from(String(config.routerToken));
    const incomingBuf = Buffer.from(incoming);

    if (
      !incoming ||
      incomingBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(incomingBuf, expectedBuf)
    ) {
      return res.status(401).json({ error: 'Unauthorized router token' });
    }
    next();
  };
}
