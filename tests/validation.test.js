import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEnrollment } from '../src/enrollments.js';

test('normaliza el codigo de estudiante y recorta el nombre', () => {
  assert.deepEqual(validateEnrollment({ studentId: ' est-001 ', studentName: ' Alex Rivera ', courseId: 1 }), { studentId: 'EST-001', studentName: 'Alex Rivera', courseId: 1 });
});
test('rechaza entradas invalidas antes de reservar cupos', () => {
  for (const body of [null, [], {}, { studentId: 'AA', studentName: 'Alex', courseId: 1 }, { studentId: 'EST-1', studentName: 'A', courseId: 1 }, { studentId: 'EST-1', studentName: 'Alex', courseId: '1' }, { studentId: 'EST-1', studentName: 'Alex', courseId: -1 }, { studentId: 'EST-1', studentName: 'Alex', courseId: 2147483648 }]) {
    assert.throws(() => validateEnrollment(body), error => error.status === 400);
  }
});
