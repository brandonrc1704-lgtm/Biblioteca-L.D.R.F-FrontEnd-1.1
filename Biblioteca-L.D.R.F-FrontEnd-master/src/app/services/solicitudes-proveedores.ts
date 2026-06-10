import { Injectable } from '@angular/core';
import { ISolicitudProveedor } from '../../models/solicitud-proveedor.model';

@Injectable({
  providedIn: 'root'
})
export class SolicitudesProveedoresService {
  private readonly STORAGE_KEY = 'solicitudes_proveedores_local';

  async getSolicitudes(): Promise<ISolicitudProveedor[]> {
    return this.getLocal();
  }

  async getSolicitud(id: number): Promise<ISolicitudProveedor | undefined> {
    return this.getLocal().find(item => item.id === id);
  }

  async createSolicitud(solicitud: ISolicitudProveedor): Promise<ISolicitudProveedor> {
    const solicitudes = this.getLocal();
    const nextId = solicitudes.length > 0 ? Math.max(...solicitudes.map(item => item.id)) + 1 : 1;
    const nuevaSolicitud: ISolicitudProveedor = {
      ...solicitud,
      id: nextId,
      createdAt: solicitud.createdAt ?? new Date()
    };

    solicitudes.push(nuevaSolicitud);
    this.saveLocal(solicitudes);
    return nuevaSolicitud;
  }

  async updateSolicitud(id: number, solicitud: ISolicitudProveedor): Promise<void> {
    const solicitudes = this.getLocal().map(item =>
      item.id === id ? { ...solicitud, id } : item
    );
    this.saveLocal(solicitudes);
  }

  async deleteSolicitud(id: number): Promise<void> {
    const solicitudes = this.getLocal().filter(item => item.id !== id);
    this.saveLocal(solicitudes);
  }

  private getLocal(): ISolicitudProveedor[] {
    const raw = localStorage.getItem(this.STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  }

  private saveLocal(solicitudes: ISolicitudProveedor[]): void {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(solicitudes));
  }
}
