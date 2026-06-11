import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { IComic } from '../../models/comic.model';
import { buildApiUrl, firstValueFromWithTimeout, isApiTimeoutError } from './api';

@Injectable({
  providedIn: 'root'
})
export class ComicsService {

  private http = inject(HttpClient);
  private readonly URL_BASE = buildApiUrl('/Inventario');
  private readonly STORAGE_KEY = 'comics_local';
  private readonly DELETED_STORAGE_KEY = 'comics_local_eliminados';
  private readonly LOCAL_COVERS_KEY = 'comics_portadas_local';

  async getComics(): Promise<IComic[]> {
    try {
      const inventario = await firstValueFromWithTimeout(this.http.get<any[]>(this.URL_BASE));
      const comicsConPortadas = this.fusionarConLocal(
        inventario.map(item => this.aplicarPortadaLocal(this.desdeApi(item)))
      );
      this.saveLocal(comicsConPortadas);
      return comicsConPortadas;
    } catch (error) {
      if (isApiTimeoutError(error)) {
        console.warn('La API demoró demasiado al cargar comics. Se usarán datos locales.');
      }

      console.warn('Usando comics locales por error de API:', error);
      return this.getLocalVisibles();
    }
  }

  async getComic(id: number): Promise<IComic> {
    try {
      const comic = this.aplicarPortadaLocal(this.normalizarComic(
        this.desdeApi(await firstValueFromWithTimeout(this.http.get<any>(`${this.URL_BASE}/${id}`)))
      ));
      this.upsertLocal(comic);
      return comic;
    } catch (error) {
      const comic = this.getLocalVisibles().find(item => Number(item.id) === Number(id));
      if (!comic) {
        throw error;
      }
      return comic;
    }
  }

  async createComic(comic: IComic): Promise<IComic> {
    const comicLimpio = this.normalizarComic(comic);
    const payload = this.paraApi(comicLimpio);
    this.desmarcarEliminado(comicLimpio.id);

    try {
      const nuevoComic = this.aplicarPortadaLocal(this.normalizarComic(
        this.desdeApi(await firstValueFromWithTimeout(this.http.post<any>(this.URL_BASE, payload)))
      ));
      this.desmarcarEliminado(nuevoComic.id);
      this.upsertLocal(nuevoComic);
      return nuevoComic;
    } catch (error) {
      console.warn('Guardando comic en localStorage por error de API:', error);
      const comics = this.getLocal();
      const nextId = comics.length > 0 ? Math.max(...comics.map(item => item.id)) + 1 : 1;
      const nuevoComic: IComic = {
        ...comicLimpio,
        id: nextId,
        createdAt: comic.createdAt ?? new Date()
      };
      this.desmarcarEliminado(nextId);
      comics.push(this.aplicarPortadaLocal(this.normalizarComic(nuevoComic)));
      this.saveLocal(comics);
      return this.aplicarPortadaLocal(this.normalizarComic(nuevoComic));
    }
  }

  async updateComic(id: number, comic: IComic): Promise<void> {
    const comicActualizado: IComic = this.normalizarComic({ ...comic, id });
    const payload = this.paraApi(comicActualizado);

    try {
      await firstValueFromWithTimeout(this.http.put<void>(`${this.URL_BASE}/${id}`, payload));
      this.upsertLocal(this.aplicarPortadaLocal(this.normalizarComic(comicActualizado)));
    } catch (error) {
      console.warn('Actualizando comic en localStorage por error de API:', error);
      this.upsertLocal(this.aplicarPortadaLocal(this.normalizarComic(comicActualizado)));
    }
  }

  async deleteComic(id: number): Promise<void> {
    try {
      await firstValueFromWithTimeout(this.http.delete<void>(`${this.URL_BASE}/${id}`));
      this.removeLocal(id);
      this.removePortadaLocal(id);
      this.desmarcarEliminado(id);
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 404) {
        this.removeLocal(id);
        this.removePortadaLocal(id);
        this.desmarcarEliminado(id);
        return;
      }

      console.error('No se pudo eliminar el recurso en la API:', error);
      throw error;
    }
  }

  setPortadaLocal(id: number, portadaDataUrl: string): void {
    const portadas = this.getPortadasLocales();
    portadas[id] = portadaDataUrl;
    localStorage.setItem(this.LOCAL_COVERS_KEY, JSON.stringify(portadas));

    const comicExistente = this.getLocal().find(item => Number(item.id) === Number(id));
    if (comicExistente) {
      this.upsertLocal(this.aplicarPortadaLocal(this.normalizarComic(comicExistente)));
    }
  }

  removePortadaLocal(id: number): void {
    const portadas = this.getPortadasLocales();
    if (!(id in portadas)) {
      return;
    }

    delete portadas[id];
    localStorage.setItem(this.LOCAL_COVERS_KEY, JSON.stringify(portadas));

    const comicExistente = this.getLocal().find(item => Number(item.id) === Number(id));
    if (!comicExistente) {
      return;
    }

    const comicSinOverlay = this.normalizarComic({
      ...comicExistente,
      portada: comicExistente.portadaRemota ?? comicExistente.portada ?? '',
      portadaRemota: comicExistente.portadaRemota ?? comicExistente.portada ?? ''
    });
    this.upsertLocal(comicSinOverlay);
  }

  async agregarStock(id: number, cantidad: number): Promise<void> {
    const comic = await this.getComic(id);
    const stockActual = Number(comic.stock) || 0;
    const cantidadAgregar = Number(cantidad) || 0;

    await this.updateComic(id, {
      ...comic,
      stock: stockActual + cantidadAgregar
    });
  }

  async reducirStock(id: number, cantidad: number): Promise<void> {
    const comic = await this.getComic(id);
    const stockActual = Number(comic.stock) || 0;
    const cantidadReducir = Number(cantidad) || 0;

    if (cantidadReducir <= 0) {
      return;
    }

    if (stockActual < cantidadReducir) {
      throw new Error(`Stock insuficiente para "${comic.nombre}"`);
    }

    await this.updateComic(id, {
      ...comic,
      stock: stockActual - cantidadReducir
    });
  }

  private getLocal(): IComic[] {
    const raw = localStorage.getItem(this.STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  }

  private saveLocal(comics: IComic[]): void {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(comics));
  }

  private getEliminados(): number[] {
    localStorage.removeItem(this.DELETED_STORAGE_KEY);
    return [];
  }

  private saveEliminados(ids: number[]): void {
    localStorage.setItem(this.DELETED_STORAGE_KEY, JSON.stringify(Array.from(new Set(ids))));
  }

  private marcarEliminado(id: number): void {
    if (!id) {
      return;
    }

    this.saveEliminados([...this.getEliminados(), Number(id)]);
  }

  private desmarcarEliminado(id: number): void {
    if (!id) {
      return;
    }

    this.saveEliminados(this.getEliminados().filter(item => Number(item) !== Number(id)));
  }

  private getLocalVisibles(): IComic[] {
    const eliminados = this.getEliminados();
    return this.getLocal()
      .filter(comic => !eliminados.includes(Number(comic.id)))
      .map(comic => this.aplicarPortadaLocal(this.normalizarComic(comic)));
  }

  private fusionarConLocal(comicsRemotos: IComic[]): IComic[] {
    const eliminados = this.getEliminados();
    const comicsLocales = this.getLocalVisibles();
    const remotosVisibles = comicsRemotos.filter(comic => !eliminados.includes(Number(comic.id)));
    const fusionados = remotosVisibles.map(comic => this.fusionarComic(comic));
    const idsFusionados = new Set(fusionados.map(comic => Number(comic.id)));
    const codigosFusionados = new Set(fusionados.map(comic => (comic.codigoInterno ?? '').trim().toLowerCase()).filter(Boolean));
    const soloLocales = comicsLocales.filter(comic =>
      !idsFusionados.has(Number(comic.id)) &&
      !codigosFusionados.has((comic.codigoInterno ?? '').trim().toLowerCase())
    );

    return [...fusionados, ...soloLocales];
  }

  private fusionarComic(comic: IComic): IComic {
    const comicLocal = this.getLocal().find(item =>
      Number(item.id) === Number(comic.id) ||
      (!!item.codigoInterno && !!comic.codigoInterno &&
        item.codigoInterno.trim().toLowerCase() === comic.codigoInterno.trim().toLowerCase())
    );

    if (!comicLocal) {
      return this.aplicarPortadaLocal(this.normalizarComic(comic));
    }

    return this.aplicarPortadaLocal(this.normalizarComic({
      ...comic,
      ...comicLocal,
      id: comicLocal.id || comic.id,
      portadaRemota: comicLocal.portadaRemota ?? comic.portadaRemota,
      createdAt: comicLocal.createdAt ?? comic.createdAt
    }));
  }

  private upsertLocal(comic: IComic): void {
    const comics = this.getLocal();
    const index = comics.findIndex(item => Number(item.id) === Number(comic.id));

    if (index >= 0) {
      comics[index] = { ...comics[index], ...comic };
    } else {
      comics.push(comic);
    }

    this.saveLocal(comics);
  }

  private removeLocal(id: number): void {
    const comics = this.getLocal().filter(item => item.id !== id);
    this.saveLocal(comics);
  }

  private getPortadasLocales(): Record<number, string> {
    const raw = localStorage.getItem(this.LOCAL_COVERS_KEY);
    return raw ? JSON.parse(raw) : {};
  }

  private aplicarPortadaLocal(comic: IComic): IComic {
    const portadaLocal = this.getPortadasLocales()[comic.id];
    const portadaRemota = comic.portadaRemota ?? comic.portada ?? '';

    if (!portadaLocal) {
      return {
        ...comic,
        portadaRemota
      };
    }

    return {
      ...comic,
      portadaRemota,
      portada: portadaLocal
    };
  }

  private prepararPayload(comic: IComic): IComic {
    const portada = comic.portada ?? '';
    const portadaEsLocal = portada.startsWith('data:') || portada.startsWith('blob:');

    return {
      ...comic,
      portada: portadaEsLocal ? (comic.portadaRemota ?? '') : portada
    };
  }

  private normalizarComic(comic: IComic): IComic {
    return {
      ...comic,
      id: Number((comic as any).idProducto ?? comic.id) || 0,
      idProveedor: Number(comic.idProveedor) || 0,
      tipoObjeto: this.normalizarTipoObjeto(comic.tipoObjeto ?? comic.version),
      version: this.normalizarTipoObjeto(comic.tipoObjeto ?? comic.version),
      valorBase: Number(comic.valorBase) || 0,
      precioFinal: Number(comic.precioFinal) || 0,
      stock: Number((comic as any).stockFisico ?? comic.stock) || 0,
      portada: comic.portada ?? '',
      portadaRemota: comic.portadaRemota ?? comic.portada ?? ''
    };
  }

  private desdeApi(item: any): IComic {
    return this.normalizarComic({
      id: Number(item?.idProducto ?? item?.id ?? 0),
      idProveedor: Number(item?.idProveedor ?? 0),
      codigoInterno: item?.codigoInterno ?? '',
      tipoObjeto: item?.tipoObjeto ?? 'libro_fisico',
      nombre: item?.nombre ?? '',
      descripcion: item?.descripcion ?? '',
      autor: item?.autor ?? '',
      editorial: item?.editorial ?? '',
      numeroSaga: item?.numeroSaga ?? '',
      edicion: item?.edicion ?? '',
      categoria: item?.categoria ?? '',
      ubicacion: item?.ubicacion ?? '',
      portada: item?.portada ?? '',
      portadaRemota: item?.portada ?? '',
      archivoUrl: item?.archivoUrl ?? '',
      tipoArchivo: item?.tipoArchivo ?? null,
      tamanoMb: item?.tamanoMb ?? null,
      version: item?.tipoObjeto ?? 'libro_fisico',
      valorBase: Number(item?.valorBase ?? 0),
      precioFinal: Number(item?.precioFinal ?? 0),
      stock: Number(item?.stockFisico ?? 0),
      permitePrestamo: item?.permitePrestamo ?? true,
      permiteDescarga: item?.permiteDescarga ?? false,
      estado: item?.estado ?? 'disponible',
      createdAt: item?.creadoEn ? new Date(item.creadoEn) : undefined,
      actualizadoEn: item?.actualizadoEn
    });
  }

  private paraApi(comic: IComic): any {
    const limpio = this.prepararPayload(this.normalizarComic(comic));

    return {
      idProducto: Number(limpio.id) || 0,
      codigoInterno: limpio.codigoInterno || null,
      tipoObjeto: this.normalizarTipoObjeto(limpio.tipoObjeto ?? limpio.version),
      nombre: limpio.nombre,
      descripcion: limpio.descripcion || null,
      autor: limpio.autor || null,
      editorial: limpio.editorial || null,
      numeroSaga: limpio.numeroSaga || null,
      edicion: limpio.edicion || null,
      categoria: limpio.categoria || null,
      ubicacion: limpio.ubicacion || null,
      portada: limpio.portada || null,
      archivoUrl: limpio.archivoUrl || null,
      tipoArchivo: limpio.tipoArchivo || null,
      tamanoMb: limpio.tamanoMb ?? null,
      stockFisico: Number(limpio.stock) || 0,
      permitePrestamo: limpio.permitePrestamo ?? true,
      permiteDescarga: limpio.permiteDescarga ?? false,
      estado: limpio.estado || 'disponible'
    };
  }

  private normalizarTipoObjeto(valor: string | null | undefined): string {
    const tipo = (valor ?? '').trim();
    const tiposValidos = ['libro_fisico', 'libro_digital', 'equipo_institucion'];
    return tiposValidos.includes(tipo) ? tipo : 'libro_fisico';
  }
}
