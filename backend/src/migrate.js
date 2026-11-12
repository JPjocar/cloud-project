import { readdir, readFile } from 'node:fs/promises';
import { createPool } from './db.js';
import { log } from './logger.js';

const pool = createPool();
const client = await pool.connect();
try {
  await client.query('SELECT pg_advisory_lock(20261112)');
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  const directory = new URL('../database/migrations/', import.meta.url);
  for (const name of (await readdir(directory)).filter(n => n.endsWith('.sql')).sort()) {
    if ((await client.query('SELECT 1 FROM schema_migrations WHERE name=$1', [name])).rowCount) continue;
    await client.query('BEGIN');
    try {
      await client.query(await readFile(new URL(name, directory), 'utf8'));
      await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [name]);
      await client.query('COMMIT');
      log('info', 'migration_applied', { name });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  }
  if (!process.env.API_DB_PASSWORD) throw new Error('Falta API_DB_PASSWORD');
  const exists = await client.query("SELECT 1 FROM pg_roles WHERE rolname='resiliencelab_api'");
  const roleCommand = exists.rowCount ? 'ALTER ROLE resiliencelab_api WITH LOGIN PASSWORD %L' : 'CREATE ROLE resiliencelab_api WITH LOGIN PASSWORD %L';
  const roleSql = await client.query('SELECT format($1::text,$2::text) AS sql', [roleCommand, process.env.API_DB_PASSWORD]);
  await client.query(roleSql.rows[0].sql);
  await client.query('GRANT USAGE ON SCHEMA public TO resiliencelab_api');
  await client.query('GRANT SELECT ON courses, enrollments, idempotency_requests, lab_events, lab_runs TO resiliencelab_api');
  await client.query('GRANT INSERT ON enrollments, idempotency_requests TO resiliencelab_api');
  await client.query('GRANT USAGE, SELECT ON SEQUENCE enrollments_id_seq TO resiliencelab_api');
  await client.query('GRANT EXECUTE ON FUNCTION lock_course(INTEGER) TO resiliencelab_api');
  log('info', 'database_ready');
} catch (error) {
  log('error', 'migration_failed', { error: error.message });
  process.exitCode = 1;
} finally {
  await client.query('SELECT pg_advisory_unlock(20261112)');
  client.release();
  await pool.end();
}
