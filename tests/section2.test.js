import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createPool } from '../src/db.js';

const pool = createPool();
const base = process.env.BASE_URL || 'http://traefik';
const courses = [];
const run = randomUUID().slice(0, 8).toUpperCase();
async function makeCourse() {
  const { rows } = await pool.query('INSERT INTO courses(code,name,capacity) VALUES ($1,$2,3) RETURNING id', [`TEST-IDEM-${run}-${courses.length}`, 'Prueba idempotencia']);
  courses.push(rows[0].id);
  return rows[0].id;
}
async function post(body, key) {
  const response = await fetch(`${base}/api/enrollments`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify(body) });
  return { status: response.status, body: await response.json(), replayed: response.headers.get('idempotency-replayed') };
}
after(async () => {
  try { for (const id of courses) { await pool.query('DELETE FROM enrollments WHERE course_id=$1', [id]); await pool.query('DELETE FROM courses WHERE id=$1', [id]); } }
  finally { await pool.end(); }
});
test('idempotencia concurrente entre replicas devuelve una sola matricula', async () => {
  const courseId = await makeCourse();
  const body = { courseId, studentId: `${run}-IDEM`, studentName: 'Prueba idempotencia' };
  const key = `idem-${randomUUID()}`;
  const responses = await Promise.all(Array.from({ length: 12 }, () => post(body, key)));
  assert.ok(responses.every(r => r.status === 201));
  assert.equal(new Set(responses.map(r => r.body.data.id)).size, 1);
  assert.equal(responses.filter(r => r.replayed === 'false').length, 1);
  assert.equal(responses.filter(r => r.replayed === 'true').length, 11);
  assert.equal((await pool.query('SELECT enrolled FROM courses WHERE id=$1', [courseId])).rows[0].enrolled, 1);
  const retry = await post(body, key);
  assert.equal(retry.replayed, 'true');
  assert.deepEqual(retry.body.data, responses[0].body.data);
  assert.equal((await post({ ...body, studentName: 'Otros datos' }, key)).body.error.code, 'IDEMPOTENCY_CONFLICT');
  assert.equal((await post(body, 'x')).status, 400);
});
test('rol API sin privilegios de superusuario, DDL, borrado ni cambios de cupos', async () => {
  const { rows } = await pool.query("SELECT rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname='resiliencelab_api'");
  assert.deepEqual(rows[0], { rolsuper: false, rolcreatedb: false, rolcreaterole: false });
  const privileges = await pool.query("SELECT has_table_privilege('resiliencelab_api','courses','UPDATE') AS update, has_table_privilege('resiliencelab_api','enrollments','DELETE') AS delete, has_schema_privilege('resiliencelab_api','public','CREATE') AS create");
  assert.deepEqual(privileges.rows[0], { update: false, delete: false, create: false });
});
test('liveness y readiness separadas y consultas de administracion y sistema', async () => {
  for (const path of ['/live', '/ready']) assert.equal((await fetch(`http://backend-1:3000${path}`)).status, 200);
  const system = await (await fetch(`${base}/api/system`)).json();
  assert.equal(system.configuredReplicas, Number(process.env.EXPECTED_REPLICAS || 2));
  assert.equal(system.availableReplicas, system.configuredReplicas);
  assert.ok(system.instances.every(i => i.ready));
  const overview = await (await fetch(`${base}/api/admin/overview`)).json();
  assert.equal(overview.data.capacity - overview.data.enrolled, overview.data.remaining);
  for (const path of ['/api/lab/results', '/api/lab/events']) assert.ok(Array.isArray((await (await fetch(base + path)).json()).data));
});
test('degradacion requiere token, limita retraso y solo realiza una lectura', async () => {
  assert.equal((await fetch(`${base}/api/lab/probe?delayMs=100`)).status, 403);
  const headers = { 'X-Lab-Token': process.env.LAB_TOKEN };
  assert.equal((await fetch(`${base}/api/lab/probe?delayMs=1001`, { headers })).status, 400);
  const before = Number((await pool.query('SELECT count(*) FROM enrollments')).rows[0].count);
  const started = performance.now();
  assert.equal((await fetch(`${base}/api/lab/probe?delayMs=120`, { headers })).status, 200);
  assert.ok(performance.now() - started >= 110);
  assert.equal(Number((await pool.query('SELECT count(*) FROM enrollments')).rows[0].count), before);
});
