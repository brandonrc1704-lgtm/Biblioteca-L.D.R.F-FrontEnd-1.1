import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { IHorarioSeccion } from '../../models/horario-seccion.model';
import { buildApiUrl, firstValueFromWithTimeout } from './api';

@Injectable({ providedIn: 'root' })
export class HorariosSeccionesService {
  private http = inject(HttpClient);
  private readonly URL_BASE = buildApiUrl('/HorarioSeccion');

  getHorarios(): Promise<IHorarioSeccion[]> {
    return firstValueFromWithTimeout(this.http.get<IHorarioSeccion[]>(this.URL_BASE));
  }

  createHorario(horario: IHorarioSeccion): Promise<IHorarioSeccion> {
    return firstValueFromWithTimeout(this.http.post<IHorarioSeccion>(this.URL_BASE, horario));
  }

  updateHorario(id: number, horario: IHorarioSeccion): Promise<void> {
    return firstValueFromWithTimeout(this.http.put<void>(`${this.URL_BASE}/${id}`, { ...horario, idHorario: id }));
  }

  deleteHorario(id: number): Promise<void> {
    return firstValueFromWithTimeout(this.http.delete<void>(`${this.URL_BASE}/${id}`));
  }
}
