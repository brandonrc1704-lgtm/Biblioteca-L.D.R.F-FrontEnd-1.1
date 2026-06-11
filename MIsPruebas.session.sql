-- =========================================================
-- SCRIPT BASE - BIBLIOTECA L.D.R.F
-- PostgreSQL
-- =========================================================

-- =========================================================
-- 1. TABLA: usuarios
-- =========================================================
CREATE TABLE IF NOT EXISTS usuarios (
  id_usuario SERIAL PRIMARY KEY,
  credencial VARCHAR(100) NOT NULL UNIQUE,
  nombres VARCHAR(100) NOT NULL,
  apellidos VARCHAR(150) NOT NULL,
  cedula VARCHAR(100) NOT NULL UNIQUE,
  correo VARCHAR(150) NOT NULL UNIQUE,
  telefono VARCHAR(20),
  fecha_nacimiento DATE,
  seccion VARCHAR(50),
  clave VARCHAR(255) NOT NULL,
  rol VARCHAR(20) NOT NULL DEFAULT 'estudiante',
  estado VARCHAR(20) NOT NULL DEFAULT 'activo',
  token_activo VARCHAR(255),
  creado_en TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_usuarios_rol CHECK (rol IN ('administracion', 'maestro', 'estudiante')),
  CONSTRAINT chk_usuarios_estado CHECK (estado IN ('activo', 'inactivo'))
);

-- =========================================================
-- 2. TABLA: inventario
-- =========================================================
CREATE TABLE IF NOT EXISTS inventario (
  id_producto SERIAL PRIMARY KEY,
  codigo_interno VARCHAR(100) UNIQUE,
  tipo_objeto VARCHAR(30) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  descripcion TEXT,
  autor VARCHAR(150),
  editorial VARCHAR(150),
  numero_saga VARCHAR(50),
  edicion VARCHAR(255),
  categoria VARCHAR(100),
  ubicacion VARCHAR(100),
  portada VARCHAR(255),
  archivo_url VARCHAR(500),
  tipo_archivo VARCHAR(10),
  tamano_mb NUMERIC(5,2),
  stock_fisico INTEGER NOT NULL DEFAULT 0,
  permite_prestamo BOOLEAN NOT NULL DEFAULT TRUE,
  permite_descarga BOOLEAN NOT NULL DEFAULT FALSE,
  estado VARCHAR(20) NOT NULL DEFAULT 'disponible',
  creado_en TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_inventario_tipo_objeto CHECK (tipo_objeto IN ('libro_fisico', 'libro_digital', 'equipo_institucion')),
  CONSTRAINT chk_inventario_tipo_archivo CHECK (tipo_archivo IN ('pdf', 'epub') OR tipo_archivo IS NULL),
  CONSTRAINT chk_inventario_estado CHECK (estado IN ('disponible', 'prestado', 'danado', 'baja')),
  CONSTRAINT chk_inventario_stock CHECK (stock_fisico >= 0)
);

-- =========================================================
-- 3. TABLA: prestamos
-- =========================================================
CREATE TABLE IF NOT EXISTS prestamos (
  id_prestamo SERIAL PRIMARY KEY,
  id_usuario INTEGER NOT NULL,
  id_producto INTEGER NOT NULL,
  fecha_prestamo TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  fecha_limite DATE NOT NULL,
  fecha_devolucion TIMESTAMP WITHOUT TIME ZONE,
  renovaciones INTEGER NOT NULL DEFAULT 0,
  estado VARCHAR(20) NOT NULL DEFAULT 'activo',
  entregado_por INTEGER,
  recibido_por INTEGER,
  observaciones TEXT,
  creado_en TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_prestamos_estado CHECK (estado IN ('activo', 'devuelto', 'atrasado', 'perdido')),
  CONSTRAINT chk_prestamos_renovaciones CHECK (renovaciones >= 0),
  CONSTRAINT fk_prestamos_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_prestamos_producto FOREIGN KEY (id_producto) REFERENCES inventario(id_producto) ON DELETE RESTRICT,
  CONSTRAINT fk_prestamos_entregado_por FOREIGN KEY (entregado_por) REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_prestamos_recibido_por FOREIGN KEY (recibido_por) REFERENCES usuarios(id_usuario) ON DELETE RESTRICT
);

-- =========================================================
-- 4. TABLA: sanciones
-- =========================================================
CREATE TABLE IF NOT EXISTS sanciones (
  id_sancion SERIAL PRIMARY KEY,
  id_usuario INTEGER NOT NULL,
  id_prestamo INTEGER,
  motivo VARCHAR(255) NOT NULL,
  dias_sancion INTEGER NOT NULL DEFAULT 1,
  fecha_inicio DATE NOT NULL DEFAULT CURRENT_DATE,
  fecha_fin DATE NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'activa',
  observaciones TEXT,
  creado_en TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_sanciones_estado CHECK (estado IN ('activa', 'cumplida', 'anulada')),
  CONSTRAINT chk_sanciones_dias CHECK (dias_sancion > 0),
  CONSTRAINT fk_sanciones_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_sanciones_prestamo FOREIGN KEY (id_prestamo) REFERENCES prestamos(id_prestamo) ON DELETE RESTRICT
);

-- =========================================================
-- 5. TABLA: descargas
-- =========================================================
CREATE TABLE IF NOT EXISTS descargas (
  id_descarga SERIAL PRIMARY KEY,
  id_usuario INTEGER NOT NULL,
  id_producto INTEGER NOT NULL,
  fecha_descarga TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  ip_descarga VARCHAR(45),
  dispositivo VARCHAR(150),
  observaciones TEXT,
  CONSTRAINT fk_descargas_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_descargas_producto FOREIGN KEY (id_producto) REFERENCES inventario(id_producto) ON DELETE RESTRICT
);

-- =========================================================
-- 6. TABLA: horarios_secciones
-- =========================================================
CREATE TABLE IF NOT EXISTS horarios_secciones (
  id_horario SERIAL PRIMARY KEY,
  seccion VARCHAR(50) NOT NULL,
  dia_semana VARCHAR(20) NOT NULL,
  hora_inicio TIME WITHOUT TIME ZONE NOT NULL,
  hora_fin TIME WITHOUT TIME ZONE NOT NULL,
  materia VARCHAR(100),
  docente VARCHAR(150),
  aula VARCHAR(50),
  estado VARCHAR(20) NOT NULL DEFAULT 'clase',
  observaciones TEXT,
  creado_en TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_horarios_dia CHECK (dia_semana IN ('lunes', 'martes', 'miercoles', 'jueves', 'viernes')),
  CONSTRAINT chk_horarios_estado CHECK (estado IN ('clase', 'libre', 'receso')),
  CONSTRAINT chk_horarios_horas CHECK (hora_inicio < hora_fin)
);

-- =========================================================
-- INDICES RECOMENDADOS
-- =========================================================
CREATE INDEX IF NOT EXISTS idx_prestamos_usuario ON prestamos(id_usuario);
CREATE INDEX IF NOT EXISTS idx_prestamos_producto ON prestamos(id_producto);
CREATE INDEX IF NOT EXISTS idx_prestamos_estado ON prestamos(estado);
CREATE INDEX IF NOT EXISTS idx_sanciones_usuario ON sanciones(id_usuario);
CREATE INDEX IF NOT EXISTS idx_sanciones_estado ON sanciones(estado);
CREATE INDEX IF NOT EXISTS idx_descargas_usuario ON descargas(id_usuario);
CREATE INDEX IF NOT EXISTS idx_descargas_producto ON descargas(id_producto);
CREATE INDEX IF NOT EXISTS idx_horarios_seccion ON horarios_secciones(seccion);

-- =========================================================
-- FUNCION PARA ACTUALIZAR actualizado_en
-- =========================================================
CREATE OR REPLACE FUNCTION actualizar_fecha_modificacion()
RETURNS TRIGGER AS $$
BEGIN
  NEW.actualizado_en = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =========================================================
-- TRIGGERS DE actualizado_en
-- =========================================================
DROP TRIGGER IF EXISTS trg_usuarios_actualizado_en ON usuarios;
CREATE TRIGGER trg_usuarios_actualizado_en
BEFORE UPDATE ON usuarios
FOR EACH ROW
EXECUTE FUNCTION actualizar_fecha_modificacion();

DROP TRIGGER IF EXISTS trg_inventario_actualizado_en ON inventario;
CREATE TRIGGER trg_inventario_actualizado_en
BEFORE UPDATE ON inventario
FOR EACH ROW
EXECUTE FUNCTION actualizar_fecha_modificacion();

DROP TRIGGER IF EXISTS trg_prestamos_actualizado_en ON prestamos;
CREATE TRIGGER trg_prestamos_actualizado_en
BEFORE UPDATE ON prestamos
FOR EACH ROW
EXECUTE FUNCTION actualizar_fecha_modificacion();

DROP TRIGGER IF EXISTS trg_sanciones_actualizado_en ON sanciones;
CREATE TRIGGER trg_sanciones_actualizado_en
BEFORE UPDATE ON sanciones
FOR EACH ROW
EXECUTE FUNCTION actualizar_fecha_modificacion();

DROP TRIGGER IF EXISTS trg_horarios_actualizado_en ON horarios_secciones;
CREATE TRIGGER trg_horarios_actualizado_en
BEFORE UPDATE ON horarios_secciones
FOR EACH ROW
EXECUTE FUNCTION actualizar_fecha_modificacion();

-- =========================================================
-- VISTA: sanciones activas
-- =========================================================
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

-- =========================================================
-- VISTA: prestamos pendientes
-- =========================================================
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

-- =========================================================
-- VISTA: horarios por seccion
-- =========================================================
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
