INSERT INTO courses(code, name, capacity) VALUES
  ('CLD-301', 'Servicios Cloud', 30),
  ('SIS-204', 'Sistemas distribuidos', 20),
  ('BD-202', 'Bases de datos', 25),
  ('RED-210', 'Redes y comunicaciones', 15),
  ('LAB-005', 'Laboratorio de concurrencia', 5)
ON CONFLICT (code) DO NOTHING;
