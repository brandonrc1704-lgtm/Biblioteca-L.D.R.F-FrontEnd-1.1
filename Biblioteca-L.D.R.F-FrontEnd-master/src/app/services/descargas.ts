import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { IDescarga } from '../../models/descarga.model';
import { buildApiUrl, firstValueFromWithTimeout } from './api';

@Injectable({ providedIn: 'root' })
export class DescargasService {
  private http = inject(HttpClient);
  private readonly URL_BASE = buildApiUrl('/Descarga');

  getDescargas(): Promise<IDescarga[]> {
    return firstValueFromWithTimeout(this.http.get<IDescarga[]>(this.URL_BASE));
  }

  createDescarga(descarga: IDescarga): Promise<IDescarga> {
    return firstValueFromWithTimeout(this.http.post<IDescarga>(this.URL_BASE, descarga));
  }

  deleteDescarga(id: number): Promise<void> {
    return firstValueFromWithTimeout(this.http.delete<void>(`${this.URL_BASE}/${id}`));
  }
}
