CREATE TABLE courses (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  enrolled INTEGER NOT NULL DEFAULT 0 CHECK (enrolled >= 0 AND enrolled <= capacity)
);

CREATE TABLE enrollments (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id VARCHAR(32) NOT NULL CHECK (student_id ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'),
  student_name VARCHAR(100) NOT NULL CHECK (length(trim(student_name)) >= 2),
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT enrollment_student_course_unique UNIQUE (student_id, course_id)
);

-- UPDATE toma un bloqueo de fila; el predicado se reevalua tras cada espera.
-- La reserva se revierte junto al INSERT ante un duplicado o cualquier error.
CREATE FUNCTION reserve_course_seat() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE courses SET enrolled = enrolled + 1
    WHERE id = NEW.course_id AND enrolled < capacity;
  IF NOT FOUND THEN
    IF NOT EXISTS (SELECT 1 FROM courses WHERE id = NEW.course_id) THEN
      RAISE EXCEPTION 'course_not_found' USING ERRCODE = '23503';
    END IF;
    RAISE EXCEPTION 'course_full' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER reserve_seat BEFORE INSERT ON enrollments
  FOR EACH ROW EXECUTE FUNCTION reserve_course_seat();

CREATE FUNCTION release_course_seat() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE courses SET enrolled = enrolled - 1 WHERE id = OLD.course_id;
  RETURN OLD;
END;
$$;
CREATE TRIGGER release_seat AFTER DELETE ON enrollments
  FOR EACH ROW EXECUTE FUNCTION release_course_seat();

-- El MVP solo inserta y consulta matriculas; impide moverlas sin reservar cupo.
CREATE FUNCTION reject_enrollment_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Las matriculas son inmutables';
END;
$$;
CREATE TRIGGER immutable_enrollment BEFORE UPDATE ON enrollments
  FOR EACH ROW EXECUTE FUNCTION reject_enrollment_update();
