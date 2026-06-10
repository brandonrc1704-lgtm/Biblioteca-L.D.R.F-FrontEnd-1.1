import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { IVenta } from '../../models/venta.model';
import { buildApiUrl, firstValueFromWithTimeout, isApiTimeoutError } from './api';

@Injectable({
  providedIn: 'root'
})
export class VentasService {

  private http = inject(HttpClient);
  private readonly URL_BASE = buildApiUrl('/Prestamo');
  private readonly STORAGE_KEY = 'ventas_local';

  async getVentas(): Promise<IVenta[]> {
    try {
      const prestamos = await firstValueFromWithTimeout(this.http.get<any[]>(this.URL_BASE));
      const ventas = prestamos.map(prestamo => this.desdeApi(prestamo));
      this.saveLocal(ventas);
      return ventas;
    } catch (error) {
      if (isApiTimeoutError(error)) {
        console.warn('La API demoró demasiado al cargar ventas. Se usarán datos locales.');
      }

      console.warn('Usando ventas locales por error de API:', error);
      return this.getLocal();
    }
  }

  async getVenta(id: number): Promise<IVenta> {
    try {
      return this.desdeApi(await firstValueFromWithTimeout(this.http.get<any>(`${this.URL_BASE}/${id}`)));
    } catch (error) {
      const venta = this.getLocal().find(item => item.id === id);
      if (!venta) {
        throw error;
      }
      return venta;
    }
  }

  async createVenta(venta: IVenta): Promise<IVenta> {
    const payload = this.paraApi(venta);

    try {
      const nuevaVenta = this.desdeApi(await firstValueFromWithTimeout(this.http.post<any>(this.URL_BASE, payload)));
      this.upsertLocal(nuevaVenta);
      return nuevaVenta;
    } catch (error) {
      console.error('No se pudo registrar el prestamo en la API:', error);
      throw new Error(this.obtenerMensajeErrorApi(error));
    }
  }

  async updateVenta(id: number, venta: IVenta): Promise<void> {
    const payload = this.paraApi({ ...venta, id });

    try {
      await firstValueFromWithTimeout(this.http.put<void>(`${this.URL_BASE}/${id}`, payload));
      this.upsertLocal({ ...venta, id });
    } catch (error) {
      console.error('No se pudo actualizar el prestamo en la API:', error);
      throw new Error(this.obtenerMensajeErrorApi(error));
    }
  }

  async deleteVenta(id: number): Promise<void> {
    try {
      await firstValueFromWithTimeout(this.http.delete<void>(`${this.URL_BASE}/${id}`));
      this.removeLocal(id);
    } catch (error) {
      console.warn('Eliminando venta en localStorage por error de API:', error);
      this.removeLocal(id);
    }
  }

  private getLocal(): IVenta[] {
    const raw = localStorage.getItem(this.STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  }

  private saveLocal(ventas: IVenta[]): void {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(ventas));
  }

  private upsertLocal(venta: IVenta): void {
    const ventas = this.getLocal();
    const index = ventas.findIndex(item => item.id === venta.id);

    if (index >= 0) {
      ventas[index] = { ...ventas[index], ...venta };
    } else {
      ventas.push(venta);
    }

    this.saveLocal(ventas);
  }

  private removeLocal(id: number): void {
    const ventas = this.getLocal().filter(item => item.id !== id);
    this.saveLocal(ventas);
  }

  private obtenerMensajeErrorApi(error: any): string {
    const mensaje = error?.error?.message ?? error?.error ?? error?.message;

    if (typeof mensaje === 'string' && mensaje.trim()) {
      return mensaje;
    }

    return 'No se pudo registrar el prestamo en la base de datos. Verifica que el backend este activo en http://localhost:5078.';
  }

  private desdeApi(prestamo: any): IVenta {
    const id = Number(prestamo?.idPrestamo ?? prestamo?.id ?? 0);
    const fechaPrestamo = this.parseFechaPrestamo(prestamo?.fechaPrestamo);

    return {
      id,
      fecha: fechaPrestamo,
      subtotal: Number(prestamo?.subtotal ?? 0),
      impuesto: Number(prestamo?.impuesto ?? 0),
      total: Number(prestamo?.total ?? 0),
      moneda: prestamo?.moneda ?? 'CRC',
      usuarioId: Number(prestamo?.idUsuario ?? prestamo?.usuarioId ?? 0),
      productoId: Number(prestamo?.idProducto ?? prestamo?.productoId ?? 0),
      descuento: Number(prestamo?.descuento ?? 0),
      estado: prestamo?.estado ?? 'activo',
      fechaLimite: prestamo?.fechaLimite,
      fechaDevolucion: prestamo?.fechaDevolucion ?? null,
      observaciones: prestamo?.observaciones ?? null
    };
  }

  private paraApi(venta: IVenta): any {
    return {
      idPrestamo: Number(venta.id) || 0,
      idUsuario: Number(venta.usuarioId) || 0,
      idProducto: Number(venta.productoId) || 1,
      fechaLimite: this.formatearFechaDateOnly(venta.fechaLimite ?? this.sumarDiasSinFinDeSemana(new Date(), 7)),
      fechaDevolucion: venta.fechaDevolucion ? this.formatearFechaDateOnly(venta.fechaDevolucion) : null,
      renovaciones: 0,
      estado: venta.estado || 'activo',
      observaciones: venta.observaciones || `Subtotal: ${venta.subtotal}; IVA: ${venta.impuesto}; Total: ${venta.total} ${venta.moneda}`
    };
  }

  private parseFechaPrestamo(fecha: any): Date | undefined {
    if (!fecha) {
      return undefined;
    }

    const fechaParsed = new Date(fecha);
    if (Number.isNaN(fechaParsed.getTime()) || fechaParsed.getFullYear() <= 1901) {
      return undefined;
    }

    return fechaParsed;
  }

  private sumarDiasSinFinDeSemana(fecha: Date, dias: number): Date {
    const resultado = new Date(fecha);
    resultado.setDate(resultado.getDate() + dias);

    if (resultado.getDay() === 6) {
      resultado.setDate(resultado.getDate() + 2);
    }

    if (resultado.getDay() === 0) {
      resultado.setDate(resultado.getDate() + 1);
    }

    return resultado;
  }

  private formatearFechaDateOnly(fecha: Date | string): string {
    if (typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      return fecha;
    }

    return new Date(fecha).toISOString().split('T')[0];
  }
}
