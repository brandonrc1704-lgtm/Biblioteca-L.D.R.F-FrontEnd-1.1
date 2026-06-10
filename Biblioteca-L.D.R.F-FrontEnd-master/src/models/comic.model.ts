export interface IComic {
  id: number;
  idProveedor: number;
  nombre: string;
  codigoInterno?: string;
  tipoObjeto?: 'libro_fisico' | 'libro_digital' | 'equipo_institucion' | string;
  descripcion?: string;
  autor?: string;
  editorial?: string;
  numeroSaga?: string;
  edicion?: string;
  categoria?: string;
  ubicacion?: string;
  portada?: string;
  portadaRemota?: string;
  archivoUrl?: string;
  tipoArchivo?: 'pdf' | 'epub' | string | null;
  tamanoMb?: number | null;
  version: string;
  valorBase: number;
  precioFinal: number;
  stock: number;
  permitePrestamo?: boolean;
  permiteDescarga?: boolean;
  estado?: string;
  createdAt?: Date;
  actualizadoEn?: Date | string;
}
