export interface ISolicitudProveedor {
  id: number;
  idProveedor: number;
  idComic?: number;
  comicSolicitado: string;
  cantidad: number;
  valorBaseUnitario?: number;
  costoTotal?: number;
  notas?: string;
  estado: string;
  createdAt?: Date;
  receivedAt?: Date;
}
