export interface IVenta {
  id: number;
  fecha?: Date;
  subtotal: number;
  impuesto: number;
  total: number;
  moneda: string;
  usuarioId: number;
  productoId?: number;
  descuento: number;
  estado?: string;
  fechaLimite?: Date | string;
  fechaDevolucion?: Date | string | null;
  observaciones?: string | null;
}
