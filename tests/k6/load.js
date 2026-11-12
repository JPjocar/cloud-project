import http from 'k6/http';
import { check, sleep } from 'k6';

const duration = __ENV.DURATION || '20s';
const vus = Number(__ENV.VUS || 10);
const scenario = __ENV.SCENARIO || 'baseline';
const name = __ENV.OUTPUT_NAME || 'load';
const probe = scenario.startsWith('degradation');
const path = probe ? `/api/lab/probe?delayMs=${__ENV.DELAY_MS || 0}` : '/api/courses';
export const options = {
  vus, duration,
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(95)', 'p(99)'],
  tags: { experiment: scenario, replicas: __ENV.REPLICAS || '2' },
  thresholds: { checks: scenario === 'failure' ? ['rate>=0'] : ['rate==1'] },
};
export default function () {
  const response = http.get(`${__ENV.BASE_URL || 'http://traefik'}${path}`, {
    headers: probe ? { 'X-Lab-Token': __ENV.LAB_TOKEN } : {}, timeout: '5s', tags: { name: path.split('?')[0] },
  });
  check(response, { 'HTTP 200': r => r.status === 200 });
  sleep(0.05);
}
export function handleSummary(data) {
  const result = {
    scenario, replicas: Number(__ENV.REPLICAS || 2), vus, duration,
    requests: data.metrics.http_reqs.values.count,
    rps: data.metrics.http_reqs.values.rate,
    mean_ms: data.metrics.http_req_duration.values.avg,
    p95_ms: data.metrics.http_req_duration.values['p(95)'],
    error_rate: data.metrics.http_req_failed.values.rate,
    created_at: new Date().toISOString(),
    metrics: data.metrics,
  };
  return { [`/results/${name}.json`]: JSON.stringify(result, null, 2), stdout: JSON.stringify({ scenario, requests: result.requests, rps: result.rps, mean_ms: result.mean_ms, p95_ms: result.p95_ms, error_rate: result.error_rate }) + '\n' };
}
