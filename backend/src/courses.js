export async function listCourses(pool) {
  return (await pool.query('SELECT id, code, name, capacity, enrolled, capacity-enrolled AS remaining FROM courses ORDER BY id')).rows;
}
export async function courseSummary(pool) {
  return (await pool.query('SELECT count(*)::int AS courses, coalesce(sum(capacity),0)::int AS capacity, coalesce(sum(enrolled),0)::int AS enrolled, coalesce(sum(capacity-enrolled),0)::int AS remaining FROM courses')).rows[0];
}
