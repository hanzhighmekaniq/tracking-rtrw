/**
 * Lightweight Server-Sent Events (SSE) broadcaster for real-time mobile dashboard updates.
 */
export function createSseHub() {
  const clients = new Set();

  function addClient(res) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    res.write(`event: connected\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
    clients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        cleanup();
      }
    }, 25000);

    function cleanup() {
      clearInterval(heartbeat);
      clients.delete(res);
    }

    res.on('close', cleanup);
    return cleanup;
  }

  function broadcast(eventName, payload) {
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of clients) {
      try {
        client.write(frame);
      } catch {
        clients.delete(client);
      }
    }
  }

  function closeAll() {
    for (const client of clients) {
      try {
        client.end();
      } catch {
        // Ignore already-closed stream
      }
    }
    clients.clear();
  }

  return {
    addClient,
    broadcast,
    closeAll,
    clientCount: () => clients.size,
  };
}
