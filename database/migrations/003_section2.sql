CREATE TABLE idempotency_requests (
  key VARCHAR(128) PRIMARY KEY,
  request_hash CHAR(64) NOT NULL,
  response JSONB NOT NULL,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE lab_runs (
  id UUID PRIMARY KEY,
  scenario VARCHAR(40) NOT NULL,
  replicas INTEGER NOT NULL CHECK (replicas BETWEEN 1 AND 3),
  summary JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE lab_events (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind VARCHAR(40) NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX enrollments_course_idx ON enrollments(course_id);
CREATE INDEX lab_runs_latest_idx ON lab_runs(scenario, replicas, created_at DESC);
CREATE INDEX lab_events_latest_idx ON lab_events(created_at DESC);
ALTER FUNCTION reserve_course_seat() SECURITY DEFINER;
ALTER FUNCTION reserve_course_seat() SET search_path = public, pg_temp;
ALTER FUNCTION release_course_seat() SECURITY DEFINER;
ALTER FUNCTION release_course_seat() SET search_path = public, pg_temp;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
