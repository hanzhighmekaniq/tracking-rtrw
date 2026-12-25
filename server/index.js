import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'dist', 'public');

const config = loadConfig();
const db = createDatabase(path.resolve(rootDir, config.dbPath));
const { app, sse } = createApp({ config, db, publicDir });

const server = app.listen(config.port, () => {
  console.log(`Monitor RTRW listening on http://localhost:${config.port}`);
});

function shutdown() {
  sse.closeAll();
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
