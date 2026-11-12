-- SELECT FOR UPDATE requiere privilegios de escritura. Se encapsula el bloqueo
-- para que la API no obtenga permiso UPDATE sobre los cupos.
CREATE FUNCTION lock_course(p_course_id INTEGER) RETURNS TABLE(id INTEGER)
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
    SELECT c.id FROM public.courses c WHERE c.id=p_course_id FOR UPDATE;
  $$;
REVOKE ALL ON FUNCTION lock_course(INTEGER) FROM PUBLIC;
