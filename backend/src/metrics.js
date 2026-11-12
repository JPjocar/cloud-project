import { Registry, Counter, Histogram, Gauge, collectDefaultMetrics } from '@prometheus-io/client';
import { runtimeConfig } from './config.js';

export function createMetrics(pool, instanceId) {
  const registry = new Registry();
  registry.setDefaultLabels({ instance_id: instanceId });
  collectDefaultMetrics({ register: registry });
  const requests = new Counter({ name: 'resiliencelab_http_requests_total', help: 'Respuestas HTTP de aplicacion', labelNames: ['method', 'route', 'status_code', 'outcome'], registers: [registry] });
  const duration = new Histogram({ name: 'resiliencelab_http_request_duration_seconds', help: 'Duracion de respuestas HTTP', labelNames: ['method', 'route'], buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10], registers: [registry] });
  new Gauge({ name: 'resiliencelab_database_up', help: 'Consulta PostgreSQL durante cada scrape', registers: [registry], async collect() {
    try { await pool.query('SELECT 1'); this.set(1); } catch { this.set(0); }
  } });
  new Gauge({ name: 'resiliencelab_pool_connections', help: 'Conexiones del pool por estado', labelNames: ['state'], registers: [registry], collect() {
    this.set({ state: 'total' }, pool.totalCount);
    this.set({ state: 'idle' }, pool.idleCount);
    this.set({ state: 'waiting' }, pool.waitingCount);
  } });
  new Gauge({ name: 'resiliencelab_configured_replicas', help: 'Replicas configuradas por script', registers: [registry], async collect() { this.set((await runtimeConfig()).replicas); } });
  new Gauge({ name: 'resiliencelab_lab_event_timestamp_seconds', help: 'Ultimo evento real por tipo', labelNames: ['event'], registers: [registry], async collect() {
    this.reset();
    const { rows } = await pool.query('SELECT kind, extract(epoch FROM max(created_at))::float AS ts FROM lab_events GROUP BY kind');
    for (const row of rows) this.set({ event: row.kind }, row.ts);
  } });
  const fields = { rps: 'requests_per_second', mean_ms: 'latency_mean_ms', p95_ms: 'latency_p95_ms', error_rate: 'error_rate' };
  for (const [field, suffix] of Object.entries(fields)) {
    new Gauge({ name: `resiliencelab_benchmark_${suffix}`, help: `Ultimo resultado k6 guardado: ${suffix}`, labelNames: ['scenario', 'replicas'], registers: [registry], async collect() {
      this.reset();
      const { rows } = await pool.query('SELECT DISTINCT ON (scenario, replicas) scenario, replicas, summary FROM lab_runs ORDER BY scenario, replicas, created_at DESC');
      for (const row of rows) if (Number.isFinite(row.summary[field])) this.set({ scenario: row.scenario, replicas: String(row.replicas) }, row.summary[field]);
    } });
  }
  return { registry, requests, duration };
}
