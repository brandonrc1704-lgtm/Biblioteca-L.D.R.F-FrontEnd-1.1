-- ========================= 
-- 1. VISTA DE SANCIONES ACTIVAS 
-- ========================= 
CREATE OR REPLACE VIEW vista_sanciones_activas AS 
SELECT 
  s.id_sancion, 
  u.id_usuario, 
  u.nombres, 
  u.apellidos, 
  u.cedula, 
  u.seccion, 
  s.motivo, 
  s.dias_sancion, 
  s.fecha_inicio, 
  s.fecha_fin, 
  s.estado, 
  s.observaciones 
FROM sanciones s 
INNER JOIN usuarios u 
  ON u.id_usuario = s.id_usuario 
WHERE s.estado = 'activa' 
  AND s.fecha_fin >= CURRENT_DATE; 


-- ========================= 
-- 2. VISTA DE PRÉSTAMOS PENDIENTES 
-- ========================= 
CREATE OR REPLACE VIEW vista_prestamos_pendientes AS 
SELECT 
  p.id_prestamo, 
  u.id_usuario, 
  u.nombres, 
  u.apellidos, 
  u.cedula, 
  u.seccion, 
  i.nombre AS producto, 
  i.tipo_objeto, 
  p.fecha_prestamo, 
  p.fecha_limite, 
  p.estado, 
  p.observaciones 
FROM prestamos p 
INNER JOIN usuarios u 
  ON u.id_usuario = p.id_usuario 
INNER JOIN inventario i 
  ON i.id_producto = p.id_producto 
WHERE p.fecha_devolucion IS NULL 
  AND p.estado IN ('activo', 'atrasado', 'perdido'); 


-- ========================= 
-- 3. VISTA DE HORARIOS POR SECCIÓN 
-- ========================= 
CREATE OR REPLACE VIEW vista_horarios_secciones AS 
SELECT 
  id_horario, 
  seccion, 
  dia_semana, 
  hora_inicio, 
  hora_fin, 
  materia, 
  docente, 
  aula, 
  estado, 
  observaciones 
FROM horarios_secciones; 
