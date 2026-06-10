export interface IDescarga {
  idDescarga: number;
  idUsuario: number;
  idProducto: number;
  fechaDescarga?: Date | string;
  ipDescarga?: string | null;
  dispositivo?: string | null;
  observaciones?: string | null;
}
