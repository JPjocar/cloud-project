import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createPool } from '../src/db.js';

const pool = createPool();
const base = process.env.BASE_URL || 'http://traefik';
const run = randomUUID().slice(0, 8).toUpperCase();
const createdCourses = [];
const expectedIds = Array.from({ length: Number(process.env.EXPECTED_REPLICAS || 2) }, (_, i) => `backend-${i + 1}`);
let course;
async function request(path, options = {}) {
  const response = await fetch(base + path, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers }, signal: AbortSignal.timeout(20000) });
  return { status: response.status, headers: response.headers, body: await response.json() };
}
const signup = (courseId, studentId, studentName = 'Estudiante ficticio') => request('/api/enrollments', { method: 'POST', body: JSON.stringify({ courseId, studentId, studentName }) });
async function makeCourse(capacity, suffix) {
  const { rows } = await pool.query('INSERT INTO courses(code,name,capacity) VALUES ($1,$2,$3) RETURNING *', [`TEST-${run}-${suffix}`, 'Curso temporal de prueba', capacity]);
  createdCourses.push(rows[0].id);
  return rows[0];
}
async function eventually(check, description) {
  let last;
  for (let i = 0; i < 20; i++) {
    try { return await check(); } catch (error) { last = error; await new Promise(resolve => setTimeout(resolve, 1000)); }
  }
  throw new Error(`${description}: ${last?.message}`);
}
async function queryMetric(expression) {
  const response = await fetch(`${process.env.PROMETHEUS_URL || 'http://prometheus:9090'}/api/v1/query?query=${encodeURIComponent(expression)}`);
  assert.equal(response.status, 200);
  return (await response.json()).data.result;
}
before(async () => { course = await makeCourse(3, 'BASIC'); });
after(async () => {
  try {
    for (const id of createdCourses) {
      await pool.query('DELETE FROM enrollments WHERE course_id=$1', [id]);
      await pool.query('DELETE FROM courses WHERE id=$1', [id]);
    }
  } finally { await pool.end(); }
});

test('frontend servido por Traefik y archivos estaticos disponibles', async () => {
  for (const path of ['/', '/app.js', '/styles.css']) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    if (path === '/') assert.match(await response.text(), /Registrar matr[íi]cula/);
  }
});
test('salud real, cursos y distribucion entre las dos instancias', async () => {
  const ids = new Set();
  for (let i = 0; i < 12; i++) {
    const response = await request('/api/status');
    assert.equal(response.status, 200);
    assert.equal(response.body.database, 'ok');
    assert.equal(response.headers.get('x-instance-id'), response.body.instanceId);
    ids.add(response.body.instanceId);
  }
  assert.deepEqual([...ids].sort(), expectedIds);
  const response = await request('/api/courses');
  assert.equal(response.status, 200);
  assert.ok(response.body.data.some(c => c.code === 'CLD-301'));
});
test('matricula, consulta por ID, filtro y decremento real de cupos', async () => {
  const response = await signup(course.id, `${run}-BASIC`);
  assert.equal(response.status, 201);
  const detail = await request(`/api/enrollments/${response.body.data.id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.student_id, `${run}-BASIC`);
  const list = await request(`/api/enrollments?studentId=${run.toLowerCase()}-basic`);
  assert.equal(list.body.data.length, 1);
  const courses = await request('/api/courses');
  const updated = courses.body.data.find(c => c.id === course.id);
  assert.equal(updated.remaining, 2);
  assert.equal(updated.enrolled, 1);
});
test('duplicado normalizado rechazado sin consumir un cupo', async () => {
  const response = await signup(course.id, ` ${run.toLowerCase()}-basic `);
  assert.equal(response.status, 409);
  assert.equal(response.body.error.code, 'DUPLICATE_ENROLLMENT');
  const { rows } = await pool.query('SELECT enrolled FROM courses WHERE id=$1', [course.id]);
  assert.equal(rows[0].enrolled, 1);
});
test('validaciones, JSON mal formado y recursos inexistentes', async () => {
  assert.equal((await signup(course.id, 'X')).status, 400);
  assert.equal((await request('/api/enrollments', { method: 'POST', body: '{' })).status, 400);
  assert.equal((await signup(2147483647, `${run}-NONE`)).status, 404);
  assert.equal((await request('/api/enrollments/2147483647')).status, 404);
  assert.equal((await request('/api/enrollments/abc')).status, 400);
  assert.equal((await request('/api/enrollments?studentId[]=ABC')).status, 400);
  assert.equal((await request('/api/unknown')).status, 404);
});
test('40 solicitudes simultaneas para 5 cupos: exactamente 5 confirmadas', async () => {
  const target = await makeCourse(5, 'RACE');
  const responses = await Promise.all(Array.from({ length: 40 }, (_, i) => signup(target.id, `${run}-RACE-${i}`)));
  assert.equal(responses.filter(r => r.status === 201).length, 5);
  assert.equal(responses.filter(r => r.status === 409 && r.body.error.code === 'COURSE_FULL').length, 35);
  assert.deepEqual([...new Set(responses.map(r => r.body.instanceId))].sort(), expectedIds);
  const extra = await signup(target.id, `${run}-EXTRA`);
  assert.equal(extra.status, 409);
  assert.equal(extra.body.error.code, 'COURSE_FULL');
  const { rows } = await pool.query('SELECT c.capacity,c.enrolled,count(e.id)::int AS actual FROM courses c LEFT JOIN enrollments e ON e.course_id=c.id WHERE c.id=$1 GROUP BY c.id', [target.id]);
  assert.deepEqual(rows[0], { capacity: 5, enrolled: 5, actual: 5 });
});
test('20 duplicados simultaneos: una sola matricula y un solo cupo', async () => {
  const target = await makeCourse(8, 'DUP');
  const responses = await Promise.all(Array.from({ length: 20 }, () => signup(target.id, `${run}-SAME`)));
  assert.equal(responses.filter(r => r.status === 201).length, 1);
  assert.equal(responses.filter(r => r.body.error?.code === 'DUPLICATE_ENROLLMENT').length, 19);
  const { rows } = await pool.query('SELECT enrolled FROM courses WHERE id=$1', [target.id]);
  assert.equal(rows[0].enrolled, 1);
});
test('PostgreSQL protege cupos y unicidad incluso con INSERT directo', async () => {
  const target = await makeCourse(2, 'SQL');
  const insert = id => pool.query('INSERT INTO enrollments(student_id,student_name,course_id) VALUES ($1,$2,$3)', [id, 'Prueba SQL', target.id]);
  await insert(`${run}-SQL1`);
  await assert.rejects(insert(`${run}-SQL1`), error => error.code === '23505');
  const { rows } = await pool.query('SELECT enrolled FROM courses WHERE id=$1', [target.id]);
  assert.equal(rows[0].enrolled, 1);
  const results = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => insert(`${run}-SQL-${i}`)));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.ok(results.filter(r => r.status === 'rejected').every(r => r.reason.code === 'P0001'));
});
test('Prometheus recoge ambas instancias, salud DB, contadores y duraciones reales', async () => {
  await eventually(async () => {
    const targets = await queryMetric('up{job="resiliencelab",replica!=""}');
    assert.equal(targets.length, expectedIds.length);
    assert.ok(targets.every(r => Number(r.value[1]) === 1));
    const db = await queryMetric('resiliencelab_database_up{replica!=""}');
    assert.equal(db.length, expectedIds.length);
    assert.ok(db.every(r => Number(r.value[1]) === 1));
    for (const outcome of ['success', 'failure']) {
      const total = await queryMetric(`sum(resiliencelab_http_requests_total{outcome="${outcome}"})`);
      assert.ok(Number(total[0]?.value[1]) > 0);
    }
    const durations = await queryMetric('sum(resiliencelab_http_request_duration_seconds_count)');
    assert.ok(Number(durations[0]?.value[1]) > 0);
  }, 'Recoleccion inicial de metricas');
  const expr = 'sum(resiliencelab_http_requests_total{route="/api/courses",status_code="200",replica!=""})';
  // Prometheus conserva muestras anteriores al reinicio en su volumen.
  // Sincronizar la referencia con los dos procesos evita usar un contador viejo.
  let baseline = 0;
  for (const instance of expectedIds) {
    const response = await fetch(`http://${instance}:3000/metrics`);
    assert.equal(response.status, 200);
    const metrics = await response.text();
    for (const line of metrics.split('\n')) {
      if (line.startsWith('resiliencelab_http_requests_total{') && line.includes('route="/api/courses"') && line.includes('status_code="200"')) {
        baseline += Number(line.slice(line.lastIndexOf('}') + 1).trim().split(/\s+/)[0]);
      }
    }
  }
  await eventually(async () => assert.equal(Number((await queryMetric(expr))[0]?.value[1]), baseline), 'Sincronizacion de contadores tras reinicio');
  for (let i = 0; i < 6; i++) assert.equal((await request('/api/courses')).status, 200);
  await eventually(async () => assert.ok(Number((await queryMetric(expr))[0].value[1]) >= baseline + 6), 'Incremento real del contador');
});
test('Grafana tiene datasource y dashboard aprovisionados automaticamente', async () => {
  const grafana = process.env.GRAFANA_URL || 'http://grafana:3000';
  const authorization = `Basic ${Buffer.from(`${process.env.GRAFANA_ADMIN_USER}:${process.env.GRAFANA_ADMIN_PASSWORD}`).toString('base64')}`;
  const response = await fetch(`${grafana}/api/dashboards/uid/resiliencelab-mvp`, { headers: { authorization } });
  assert.equal(response.status, 200);
  const dashboard = await response.json();
  assert.equal(dashboard.dashboard.panels.length, 17);
  assert.equal(dashboard.meta.provisioned, true);
  const datasource = await fetch(`${grafana}/api/datasources/uid/prometheus/health`, { headers: { authorization } });
  assert.equal(datasource.status, 200);
  assert.equal((await datasource.json()).status, 'OK');
});
