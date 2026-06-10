export interface ISancion {
  idSancion: number;
  idUsuario: number;
  idPrestamo?: number | null;
  motivo: string;
  diasSancion: number;
  fechaInicio?: Date | string;
  fechaFin: Date | string;
  estado: 'activa' | 'cumplida' | 'anulada' | string;
  observaciones?: string | null;
}
