import { hostname } from 'node:os';
import { createApp } from './app.js';
import { createPool } from './db.js';
import { log } from './logger.js';

const pool = createPool();
pool.on('error', error => log('error', 'pool_error', { code: error.code }));
const instanceId = process.env.INSTANCE_ID || hostname();
const server = createApp(pool, instanceId).listen(3000, '0.0.0.0', () => log('info', 'server_started', { port: 3000 }));
server.requestTimeout = 15000;
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    const timeout = setTimeout(() => process.exit(1), 10000).unref();
    server.close(async () => { await pool.end(); clearTimeout(timeout); process.exit(0); });
  });
}
