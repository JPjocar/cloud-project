import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';

test('un proceso vivo puede no estar listo: DB caida devuelve 503 sin filtrar detalles', async () => {
  let error = Object.assign(new Error('diagnostico interno confidencial'), { code: 'ECONNREFUSED' });
  const pool = { query: async () => { throw error; }, totalCount: 0, idleCount: 0, waitingCount: 0 };
  const server = createApp(pool, 'health-test').listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(`${base}/live`)).status, 200);
    assert.equal((await fetch(`${base}/ready`)).status, 503);
    const unavailable = await fetch(`${base}/api/courses`);
    assert.equal(unavailable.status, 503);
    assert.equal((await unavailable.json()).error.code, 'SERVICE_UNAVAILABLE');
    error = new Error('detalle interno que no debe salir al cliente');
    const failure = await fetch(`${base}/api/courses`);
    assert.equal(failure.status, 500);
    const body = await failure.json();
    assert.equal(body.error.code, 'INTERNAL_ERROR');
    assert.ok(!JSON.stringify(body).includes('detalle interno'));
    assert.match(body.requestId, /^[a-f0-9-]{36}$/);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
