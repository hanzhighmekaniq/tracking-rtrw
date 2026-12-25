async function requestJson(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  getMe: () => requestJson('/api/auth/me'),
  login: (username, password, remember = true) =>
    requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password, remember }),
    }),
  logout: () => requestJson('/api/auth/logout', { method: 'POST' }),
  getDashboard: () => requestJson('/api/dashboard'),
  getEvents: (limit = 80) => requestJson(`/api/events?limit=${limit}`),
  updateCustomer: (id, payload) =>
    requestJson(`/api/customers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  createNode: (payload) =>
    requestJson('/api/nodes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export function subscribeDashboardStream({ onUpdate, onStatusChange }) {
  const source = new EventSource('/api/events/stream', { withCredentials: true });

  source.addEventListener('connected', () => {
    onStatusChange?.('connected');
  });

  source.addEventListener('dashboard_update', (evt) => {
    try {
      const data = JSON.parse(evt.data);
      onUpdate(data);
    } catch {
      // Ignore malformed SSE payload
    }
  });

  source.onerror = () => {
    onStatusChange?.('reconnecting');
  };

  return () => {
    source.close();
  };
}
