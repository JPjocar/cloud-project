import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
const prometheus = process.env.PROMETHEUS_URL || 'http://prometheus:9090';
const grafana = process.env.GRAFANA_URL || 'http://grafana:3000';
const authorization = `Basic ${Buffer.from(`${process.env.GRAFANA_ADMIN_USER}:${process.env.GRAFANA_ADMIN_PASSWORD}`).toString('base64')}`;
const dashboardResponse = await fetch(`${grafana}/api/dashboards/uid/resiliencelab-mvp`, { headers: { authorization } });
assert.equal(dashboardResponse.status, 200);
const { dashboard, meta } = await dashboardResponse.json();
assert.equal(meta.provisioned, true);
assert.equal(dashboard.panels.length, 17);
const checks = [];
for (const panel of dashboard.panels) {
  for (const target of panel.targets) {
    const response = await fetch(`${prometheus}/api/v1/query?query=${encodeURIComponent(target.expr)}`);
    assert.equal(response.status, 200, panel.title);
    const result = await response.json();
    assert.equal(result.status, 'success', panel.title);
    checks.push({ panel: panel.title, valid: true, series: result.data.result.length });
  }
}
for (const metric of ['process_resident_memory_bytes', 'process_cpu_seconds_total', 'resiliencelab_benchmark_requests_per_second', 'resiliencelab_lab_event_timestamp_seconds']) {
  const response = await fetch(`${prometheus}/api/v1/query?query=${encodeURIComponent(metric)}`);
  const result = await response.json();
  assert.ok(result.data.result.length > 0, `Faltan datos reales de ${metric}`);
}
const annotations = await fetch(`${grafana}/api/annotations?tags=resiliencelab&limit=100`, { headers: { authorization } });
assert.equal(annotations.status, 200);
const events = await annotations.json();
assert.ok(events.length > 0);
const report = { passed: true, panels: checks, annotations: events.length, checkedAt: new Date().toISOString() };
await writeFile('/app/artifacts/monitoring-final.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify({ passed: true, panelQueries: checks.length, annotations: events.length }));
