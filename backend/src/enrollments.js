import { createHash } from 'node:crypto';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function validateEnrollment(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'INVALID_INPUT', 'Envía los datos de la matrícula.');
  }
  const studentId = typeof body.studentId === 'string' ? body.studentId.trim().toUpperCase() : '';
  const studentName = typeof body.studentName === 'string' ? body.studentName.trim() : '';
  if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(studentId)) {
    throw new ApiError(400, 'INVALID_INPUT', 'El código de estudiante debe tener entre 3 y 32 caracteres: letras, números, guion o guion bajo.');
  }
  if (studentName.length < 2 || studentName.length > 100 || /[\u0000-\u001f\u007f]/.test(studentName)) {
    throw new ApiError(400, 'INVALID_INPUT', 'El nombre debe tener entre 2 y 100 caracteres válidos.');
  }
  if (!Number.isSafeInteger(body.courseId) || body.courseId < 1 || body.courseId > 2147483647) {
    throw new ApiError(400, 'INVALID_INPUT', 'Selecciona un curso válido.');
  }
  return { studentId, studentName, courseId: body.courseId };
}

export async function enroll(pool, input, key) {
  if (key !== undefined && (typeof key !== 'string' || !/^[A-Za-z0-9._:-]{8,128}$/.test(key))) throw new ApiError(400, 'INVALID_IDEMPOTENCY_KEY', 'La clave de idempotencia debe tener de 8 a 128 caracteres válidos.');
  const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    if (key) {
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [key]);
      const stored = await client.query('SELECT request_hash,response FROM idempotency_requests WHERE key=$1', [key]);
      if (stored.rowCount) {
        if (stored.rows[0].request_hash !== hash) throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', 'Esta clave ya se utilizó con otros datos.');
        await client.query('COMMIT');
        return { enrollment: stored.rows[0].response, replayed: true };
      }
    }
    const course = await client.query('SELECT id FROM lock_course($1)', [input.courseId]);
    if (!course.rowCount) throw new ApiError(404, 'COURSE_NOT_FOUND', 'El curso no existe.');
    const duplicate = await client.query('SELECT id FROM enrollments WHERE course_id=$1 AND student_id=$2', [input.courseId, input.studentId]);
    if (duplicate.rowCount) throw new ApiError(409, 'DUPLICATE_ENROLLMENT', 'Este estudiante ya está matriculado en el curso.');
    const result = await client.query(
      'INSERT INTO enrollments(student_id, student_name, course_id) VALUES ($1,$2,$3) RETURNING *',
      [input.studentId, input.studentName, input.courseId]
    );
    if (key) await client.query('INSERT INTO idempotency_requests(key,request_hash,response,course_id) VALUES ($1,$2,$3,$4)', [key, hash, JSON.stringify(result.rows[0]), input.courseId]);
    await client.query('COMMIT');
    return { enrollment: result.rows[0], replayed: false };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { broken = true; }
    if (error.code === '23505') throw new ApiError(409, 'DUPLICATE_ENROLLMENT', 'Este estudiante ya está matriculado en el curso.');
    if (error.code === 'P0001') throw new ApiError(409, 'COURSE_FULL', 'El curso ya no tiene cupos disponibles.');
    throw error;
  } finally {
    client.release(broken);
  }
}
