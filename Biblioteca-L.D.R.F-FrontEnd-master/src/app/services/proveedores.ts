import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { IProveedor } from '../../models/proveedor.model';
import { buildApiUrl, firstValueFromWithTimeout, isApiTimeoutError } from './api';

@Injectable({
  providedIn: 'root'
})
export class ProveedoresService {

  private http = inject(HttpClient);
  private readonly URL_BASE = buildApiUrl('/ProveedorControl');
  private readonly STORAGE_KEY = 'proveedores_local';

  async getProveedores(): Promise<IProveedor[]> {
    try {
      const proveedores = await firstValueFromWithTimeout(this.http.get<IProveedor[]>(this.URL_BASE));
      this.saveLocal(proveedores);
      return proveedores;
    } catch (error) {
      if (isApiTimeoutError(error)) {
        console.warn('La API demoró demasiado al cargar proveedores. Se usarán datos locales.');
      }

      console.warn('Usando proveedores locales por error de API:', error);
      return this.getLocal();
    }
  }

  async getProveedor(id: number): Promise<IProveedor> {
    try {
      return await firstValueFromWithTimeout(this.http.get<IProveedor>(`${this.URL_BASE}/${id}`));
    } catch (error) {
      const proveedor = this.getLocal().find(item => item.id === id);
      if (!proveedor) {
        throw error;
      }
      return proveedor;
    }
  }

  async createProveedor(proveedor: IProveedor): Promise<IProveedor> {
    try {
      const nuevoProveedor = await firstValueFromWithTimeout(this.http.post<IProveedor>(this.URL_BASE, proveedor));
      const proveedores = this.getLocal();
      const yaExiste = proveedores.some(item => item.id === nuevoProveedor.id);
      if (!yaExiste) {
        proveedores.push(nuevoProveedor);
        this.saveLocal(proveedores);
      }
      return nuevoProveedor;
    } catch (error) {
      console.warn('Guardando proveedor en localStorage por error de API:', error);
      const proveedores = this.getLocal();
      const nextId = proveedores.length > 0 ? Math.max(...proveedores.map(item => item.id)) + 1 : 1;
      const nuevoProveedor: IProveedor = {
        ...proveedor,
        id: nextId,
        createdAt: proveedor.createdAt ?? new Date()
      };
      proveedores.push(nuevoProveedor);
      this.saveLocal(proveedores);
      return nuevoProveedor;
    }
  }

  async updateProveedor(id: number, proveedor: IProveedor): Promise<void> {
    try {
      await firstValueFromWithTimeout(this.http.put<void>(`${this.URL_BASE}/${id}`, proveedor));
      const proveedores = this.getLocal().map(item =>
        item.id === id ? { ...item, ...proveedor, id } : item
      );
      this.saveLocal(proveedores);
    } catch (error) {
      console.warn('Actualizando proveedor en localStorage por error de API:', error);
      const proveedores = this.getLocal().map(item =>
        item.id === id ? { ...proveedor, id } : item
      );
      this.saveLocal(proveedores);
    }
  }

  async deleteProveedor(id: number): Promise<void> {
    try {
      await firstValueFromWithTimeout(this.http.delete<void>(`${this.URL_BASE}/${id}`));
      const proveedores = this.getLocal().filter(item => item.id !== id);
      this.saveLocal(proveedores);
    } catch (error) {
      console.warn('Eliminando proveedor en localStorage por error de API:', error);
      const proveedores = this.getLocal().filter(item => item.id !== id);
      this.saveLocal(proveedores);
    }
  }

  private getLocal(): IProveedor[] {
    const raw = localStorage.getItem(this.STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  }

  private saveLocal(proveedores: IProveedor[]): void {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(proveedores));
  }
}
