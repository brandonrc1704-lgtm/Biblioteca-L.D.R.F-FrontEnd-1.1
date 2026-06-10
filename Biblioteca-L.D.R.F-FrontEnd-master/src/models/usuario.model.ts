export interface IUsuario {
  id: number;
  idUsuario?: number;
  credencial?: string;
  usuarioNombre: string;
  nombres?: string;
  apellidos?: string;
  cedula?: string;
  correo: string;
  telefono?: string | null;
  edad: number;
  rol: string;
  estado?: string;
  clave?: string;
  fechaNacimiento?: Date | string;
  creadoEn?: Date;
  actualizadoEn?: Date | string;
  seccion?: string | null;
  tokenActivo?: string | null;
}
