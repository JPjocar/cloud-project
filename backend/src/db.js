import pg from 'pg';

export function createPool() {
  return new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE,
    max: Number(process.env.PGPOOL_MAX || 10),
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    statement_timeout: 10000,
    idle_in_transaction_session_timeout: 15000,
    application_name: process.env.INSTANCE_ID || 'resiliencelab'
  });
}
