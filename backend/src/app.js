import express from 'express';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { ApiError, enroll, validateEnrollment } from './enrollments.js';
import { createMetrics } from './metrics.js';
import { listCourses, courseSummary } from './courses.js';
import { systemSnapshot } from './config.js';
import { log } from './logger.js';

export function createApp(pool, instanceId) {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  const { registry, requests, duration } = createMetrics(pool, instanceId);
  app.use((req, res, next) => {
    req.requestId = randomUUID();
    res.set({ 'X-Instance-Id': instanceId, 'X-Request-Id': req.requestId, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    if (!['/health', '/live', '/ready', '/metrics'].includes(req.path)) {
      const started = performance.now();
      res.on('finish', () => {
        const route = req.route?.path || 'unmatched';
        const seconds = (performance.now() - started) / 1000;
        requests.inc({ method: req.method, route, status_code: String(res.statusCode), outcome: res.statusCode < 400 ? 'success' : 'failure' });
        duration.observe({ method: req.method, route }, seconds);
        log('info', 'http_response', { requestId: req.requestId, method: req.method, route, status: res.statusCode, durationMs: Math.round(seconds * 1000) });
      });
    }
    next();
  });
  app.use(express.json({ limit: '8kb' }));
  const ready = async (req, res) => {
    try {
      await pool.query('SELECT 1 FROM courses LIMIT 1');
      res.json({ status: 'ok', database: 'ok', instanceId });
    } catch { res.status(503).json({ status: 'unavailable', database: 'unavailable', instanceId }); }
  };
  app.get('/live', (req, res) => res.json({ status: 'alive', instanceId }));
  app.get('/health', ready);
  app.get('/ready', ready);
  app.get('/api/status', ready);
  app.get('/metrics', async (req, res) => res.type(registry.contentType).send(await registry.metrics()));
  app.get('/api/courses', async (req, res) => res.json({ data: await listCourses(pool), instanceId }));
  app.get('/api/admin/overview', async (req, res) => res.json({ data: await courseSummary(pool), instanceId }));
  app.post('/api/enrollments', async (req, res) => {
    const result = await enroll(pool, validateEnrollment(req.body), req.get('Idempotency-Key'));
    res.set('Idempotency-Replayed', String(result.replayed));
    res.status(201).json({ data: result.enrollment, message: 'Matrícula confirmada.', instanceId, replayed: result.replayed });
  });
  app.get('/api/enrollments', async (req, res) => {
    const studentId = req.query.studentId;
    if (Object.keys(req.query).some(key => key !== 'studentId') || (studentId !== undefined && (typeof studentId !== 'string' || !/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(studentId.trim().toUpperCase())))) throw new ApiError(400, 'INVALID_INPUT', 'Utiliza un filtro studentId válido.');
    const { rows } = await pool.query(`SELECT e.*, c.code AS course_code, c.name AS course_name FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE ($1::text IS NULL OR e.student_id=$1) ORDER BY e.id DESC LIMIT 100`, [studentId?.trim().toUpperCase() ?? null]);
    res.json({ data: rows, limit: 100, instanceId });
  });
  app.get('/api/enrollments/:id', async (req, res) => {
    if (!/^[1-9]\d{0,9}$/.test(req.params.id) || Number(req.params.id) > 2147483647) throw new ApiError(400, 'INVALID_INPUT', 'Identificador de matrícula inválido.');
    const { rows } = await pool.query('SELECT e.*, c.code AS course_code, c.name AS course_name FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE e.id=$1', [req.params.id]);
    if (!rows.length) throw new ApiError(404, 'ENROLLMENT_NOT_FOUND', 'La matrícula no existe.');
    res.json({ data: rows[0], instanceId });
  });
  app.get('/api/system', async (req, res) => res.json(await systemSnapshot(instanceId)));
  app.get('/api/lab/results', async (req, res) => res.json({ data: (await pool.query('SELECT * FROM lab_runs ORDER BY created_at DESC LIMIT 30')).rows, instanceId }));
  app.get('/api/lab/events', async (req, res) => res.json({ data: (await pool.query('SELECT * FROM lab_events ORDER BY created_at DESC LIMIT 30')).rows, instanceId }));
  app.get('/api/lab/probe', async (req, res) => {
    const supplied = Buffer.from(req.get('X-Lab-Token') || '');
    const expected = Buffer.from(process.env.LAB_TOKEN || '');
    if (!expected.length || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) throw new ApiError(403, 'LAB_FORBIDDEN', 'La prueba controlada requiere autorización local.');
    const delay = req.query.delayMs ?? '0';
    if (typeof delay !== 'string' || !/^\d{1,4}$/.test(delay) || Number(delay) > 1000) throw new ApiError(400, 'INVALID_DELAY', 'El retraso permitido es de 0 a 1000 ms.');
    if (Number(delay)) await new Promise(resolve => setTimeout(resolve, Number(delay)));
    await pool.query('SELECT 1');
    res.json({ status: 'ok', delayMs: Number(delay), instanceId });
  });
  app.use((req, res, next) => next(new ApiError(404, 'NOT_FOUND', 'Ruta no encontrada.')));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') error = new ApiError(400, 'INVALID_JSON', 'El cuerpo debe ser JSON válido.');
    if (error.type === 'entity.too.large') error = new ApiError(413, 'BODY_TOO_LARGE', 'La solicitud supera el tamaño permitido.');
    const unavailable = ['ECONNREFUSED', 'ETIMEDOUT', '57P01', '53300', '08006', '08001', '57014'].includes(error.code) || /timeout|connection/i.test(error.message);
    const status = error instanceof ApiError ? error.status : unavailable ? 503 : 500;
    if (!(error instanceof ApiError)) log('error', 'request_failed', { requestId: req.requestId, code: error.code || 'INTERNAL_ERROR' });
    res.status(status).json({ error: { code: error instanceof ApiError ? error.code : status === 503 ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_ERROR', message: error instanceof ApiError ? error.message : 'No se pudo completar la operación. Intenta nuevamente.' }, instanceId, requestId: req.requestId });
  });
  return app;
}
