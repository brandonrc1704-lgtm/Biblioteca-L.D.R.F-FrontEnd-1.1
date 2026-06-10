import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ISancion } from '../../models/sancion.model';
import { buildApiUrl, firstValueFromWithTimeout } from './api';

@Injectable({ providedIn: 'root' })
export class SancionesService {
  private http = inject(HttpClient);
  private readonly URL_BASE = buildApiUrl('/Sancion');

  getSanciones(): Promise<ISancion[]> {
    return firstValueFromWithTimeout(this.http.get<ISancion[]>(this.URL_BASE));
  }

  createSancion(sancion: ISancion): Promise<ISancion> {
    return firstValueFromWithTimeout(this.http.post<ISancion>(this.URL_BASE, sancion));
  }

  updateSancion(id: number, sancion: ISancion): Promise<void> {
    return firstValueFromWithTimeout(this.http.put<void>(`${this.URL_BASE}/${id}`, { ...sancion, idSancion: id }));
  }

  deleteSancion(id: number): Promise<void> {
    return firstValueFromWithTimeout(this.http.delete<void>(`${this.URL_BASE}/${id}`));
  }
}
