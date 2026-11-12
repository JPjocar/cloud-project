import { readFile, writeFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { createPool } from '../src/db.js';

const pool = createPool();
const [action, ...args] = process.argv.slice(2);
const base = process.env.BASE_URL || 'http://traefik';
function safeName(name) {
  if (!/^[A-Za-z0-9_-]+$/.test(name)) throw new Error('Nombre de resultado invalido');
  return name;
}
async function event(kind, message) {
  await pool.query('INSERT INTO lab_events(kind,message) VALUES ($1,$2)', [kind, message]);
  const authorization = `Basic ${Buffer.from(`${process.env.GRAFANA_ADMIN_USER}:${process.env.GRAFANA_ADMIN_PASSWORD}`).toString('base64')}`;
  const response = await fetch(`${process.env.GRAFANA_URL || 'http://grafana:3000'}/api/annotations`, { method: 'POST', headers: { authorization, 'Content-Type': 'application/json' }, body: JSON.stringify({ time: Date.now(), tags: ['resiliencelab', kind], text: message }), signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`No se pudo anotar el evento en Grafana: ${response.status}`);
  console.log(JSON.stringify({ event: kind, message }));
}
try {
  if (action === 'event') await event(args[0], args[1]);
  else if (action === 'save-run') {
    const summary = JSON.parse(await readFile(`/app/artifacts/${safeName(args[0])}.json`, 'utf8'));
    for (const field of ['requests','rps','mean_ms','p95_ms','error_rate']) assert.ok(Number.isFinite(summary[field]), `Metrica ausente: ${field}`);
    await pool.query('INSERT INTO lab_runs(id,scenario,replicas,summary) VALUES ($1,$2,$3,$4)', [randomUUID(), summary.scenario, summary.replicas, summary]);
    console.log(JSON.stringify({ saved: args[0], scenario: summary.scenario, replicas: summary.replicas }));
  } else if (action === 'warmup') {
    const system = await (await fetch(`${base}/api/system`)).json();
    assert.equal(system.availableReplicas, system.configuredReplicas);
    const instances = new Set();
    for (let i = 0; i < 30; i++) {
      const response = await fetch(`${base}/api/courses`);
      assert.equal(response.status, 200);
      instances.add((await response.json()).instanceId);
    }
    assert.equal(instances.size, system.configuredReplicas, 'No todas las replicas configuradas reciben trafico');
    console.log(JSON.stringify({ warmupRequests: 30, instances: [...instances] }));
  } else if (action === 'observe') {
    const expected = args[0];
    const observations = [];
    for (let i = 0; i < 20; i++) {
      const started = performance.now();
      try {
        const response = await fetch(`${base}/api/status`, { signal: AbortSignal.timeout(3000) });
        const data = await response.json();
        observations.push({ at: new Date().toISOString(), status: response.status, instanceId: data.instanceId, durationMs: performance.now() - started });
      } catch { observations.push({ at: new Date().toISOString(), status: 0, instanceId: null }); }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    await writeFile(`/app/artifacts/${safeName(args[1])}.json`, JSON.stringify(observations, null, 2));
    assert.ok(observations.some(o => o.instanceId === expected && o.status === 200), 'La instancia esperada no recibio trafico');
    if (args[2] === 'only') assert.ok(observations.every(o => o.instanceId === expected && o.status === 200), 'Hubo respuestas inesperadas tras estabilizar el balanceador');
    console.log(JSON.stringify({ expected, observations: observations.length, instances: [...new Set(observations.map(o => o.instanceId))] }));
  } else if (action === 'concurrency') {
    const run = randomUUID().slice(0,8).toUpperCase();
    const course = (await pool.query('INSERT INTO courses(code,name,capacity) VALUES ($1,$2,10) RETURNING id', [`TEST-HIGH-${run}`, 'Prueba alta concurrencia'])).rows[0];
    try {
      const responses = await Promise.all(Array.from({ length: 100 }, (_, i) => fetch(`${base}/api/enrollments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: `${run}-${i}`, studentName: 'Estudiante ficticio', courseId: course.id }), signal: AbortSignal.timeout(20000) }).then(async r => ({ status: r.status, body: await r.json() }))));
      const actual = (await pool.query('SELECT c.capacity,c.enrolled,count(e.id)::int AS actual FROM courses c LEFT JOIN enrollments e ON e.course_id=c.id WHERE c.id=$1 GROUP BY c.id', [course.id])).rows[0];
      const result = { sent: responses.length, confirmed: responses.filter(r=>r.status===201).length, full: responses.filter(r=>r.body.error?.code==='COURSE_FULL').length, ...actual, instances: [...new Set(responses.map(r=>r.body.instanceId))], at: new Date().toISOString() };
      await writeFile(`/app/artifacts/${safeName(args[0] || 'concurrency')}.json`, JSON.stringify(result,null,2));
      assert.deepEqual([result.confirmed,result.full,result.enrolled,result.actual],[10,90,10,10]);
      console.log(JSON.stringify(result));
      await event('concurrency', '100 solicitudes, 10 cupos: 10 confirmaciones y 90 rechazos; consistencia SQL verificada');
    } finally { await pool.query('DELETE FROM enrollments WHERE course_id=$1',[course.id]); await pool.query('DELETE FROM courses WHERE id=$1',[course.id]); }
  } else if (action === 'prepare-persistence') {
    const id = randomUUID();
    const course = (await pool.query('INSERT INTO courses(code,name,capacity) VALUES ($1,$2,2) RETURNING id', [`TEST-PERSIST-${id.slice(0,8)}`, 'Fixture persistencia'])).rows[0];
    const body = { courseId: course.id, studentId: `PERSIST-${id.slice(0,8).toUpperCase()}`, studentName: 'Prueba persistencia' };
    const response = await fetch(`${base}/api/enrollments`, { method:'POST', headers:{'Content-Type':'application/json','Idempotency-Key':id}, body:JSON.stringify(body) });
    assert.equal(response.status,201);
    const data=await response.json();
    await writeFile('/app/artifacts/persistence-fixture.json',JSON.stringify({ key:id, body, enrollmentId:data.data.id },null,2));
    console.log('Fixture de persistencia confirmado antes del reinicio.');
  } else if (action === 'verify-persistence') {
    const fixture=JSON.parse(await readFile('/app/artifacts/persistence-fixture.json','utf8'));
    try {
      const response=await fetch(`${base}/api/enrollments`,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':fixture.key},body:JSON.stringify(fixture.body)});
      assert.equal(response.status,201);
      const data=await response.json();
      assert.equal(data.replayed,true);
      assert.equal(data.data.id,fixture.enrollmentId);
      assert.equal((await pool.query('SELECT enrolled FROM courses WHERE id=$1',[fixture.body.courseId])).rows[0].enrolled,1);
      await writeFile('/app/artifacts/persistence-result.json',JSON.stringify({passed:true, replayed:true, sameEnrollment:true, enrolled:1, checkedAt:new Date().toISOString()},null,2));
      console.log('Reinicio verificado: misma matricula, respuesta idempotente recuperada, un solo cupo.');
    } finally { await pool.query('DELETE FROM enrollments WHERE course_id=$1',[fixture.body.courseId]); await pool.query('DELETE FROM courses WHERE id=$1',[fixture.body.courseId]); }
  } else if (action === 'export') {
    const rows = (await pool.query('SELECT id,scenario,replicas,summary,created_at FROM lab_runs ORDER BY created_at')).rows;
    await writeFile('/app/artifacts/results.json', JSON.stringify(rows,null,2));
    const fields = ['scenario','replicas','requests','rps','mean_ms','p95_ms','error_rate','vus','duration','created_at'];
    const quote = value => '"' + String(value ?? '').replaceAll('"','""') + '"';
    const csv = [fields.join(','), ...rows.map(row => fields.map(field => quote(field==='replicas'?row.replicas:field==='created_at'?row.created_at.toISOString():row.summary[field])).join(','))].join('\n');
    await writeFile('/app/artifacts/results.csv',csv+'\n');
    console.log(`Exportados ${rows.length} resultados a results.json y results.csv`);
  } else throw new Error('Accion desconocida');
} finally { await pool.end(); }
