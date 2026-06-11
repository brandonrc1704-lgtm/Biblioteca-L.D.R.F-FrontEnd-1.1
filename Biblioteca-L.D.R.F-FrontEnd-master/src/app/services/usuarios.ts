import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { IUsuario } from '../../models/usuario.model';
import { buildApiUrl, firstValueFromWithTimeout, isApiTimeoutError } from './api';
import { protegerCedula, protegerClave, revelarCedula } from './proteccion-datos';

@Injectable({
  providedIn: 'root'
})
export class UsuariosService {

  private http = inject(HttpClient);
  private readonly URL_BASE = buildApiUrl('/Usuario');
  private readonly STORAGE_KEY = 'usuarios_local';
  private readonly DELETED_STORAGE_KEY = 'usuarios_local_eliminados';

  async getUsuarios(): Promise<IUsuario[]> {
    try {
      const usuariosApi = await firstValueFromWithTimeout(this.http.get<any[]>(this.URL_BASE));
      const usuarios = usuariosApi.map(usuario => this.desdeApi(usuario));
      const usuariosFusionados = this.fusionarConLocal(usuarios);
      this.saveLocal(await Promise.all(usuariosFusionados.map(usuario => this.protegerUsuario(usuario))));
      return usuariosFusionados;
    } catch (error) {
      if (isApiTimeoutError(error)) {
        console.warn('La API demoró demasiado al cargar usuarios. Se usarán datos locales.');
      }

      console.warn('Usando usuarios locales por error de API:', error);
      return this.getLocalVisibles();
    }
  }

  async getUsuario(id: number): Promise<IUsuario> {
    try {
      const usuario = this.desdeApi(await firstValueFromWithTimeout(this.http.get<any>(`${this.URL_BASE}/${id}`)));
      const usuarioFusionado = this.fusionarUsuario(usuario);
      await this.upsertLocal(usuarioFusionado);
      return usuarioFusionado;
    } catch (error) {
      const usuario = this.getLocalVisibles().find(item => Number(item.id) === Number(id));
      if (!usuario) {
        throw error;
      }
      return usuario;
    }
  }

  async createUsuario(usuario: any): Promise<any> {
    const usuarioProtegido = await this.protegerUsuario(usuario);
    const payload = await this.paraApi(usuarioProtegido);

    try {
      const nuevoUsuario = this.desdeApi(await firstValueFromWithTimeout(this.http.post<any>(`${this.URL_BASE}`, payload)));
      const usuarioFusionado = this.fusionarUsuario({
        ...usuario,
        ...nuevoUsuario
      });
      await this.upsertLocal(usuarioFusionado);
      return usuarioFusionado;
    } catch (error) {
      console.warn('Guardando usuario en localStorage por error de API:', error);
      const usuarios = this.getLocal();
      const nextId = usuarios.length > 0 ? Math.max(...usuarios.map(item => item.id)) + 1 : 1;
      const nuevoUsuario = {
        ...usuarioProtegido,
        id: nextId,
        creadoEn: usuario.creadoEn ?? new Date().toISOString()
      };
      usuarios.push(nuevoUsuario);
      this.saveLocal(usuarios);
      return this.normalizarUsuarioUi(nuevoUsuario);
    }
  }

  async updateUsuario(id: number, usuario: IUsuario): Promise<void> {
    const usuarioActualizado = await this.protegerUsuario({ ...usuario, id });
    const payload = await this.paraApi(usuarioActualizado);

    try {
      await firstValueFromWithTimeout(this.http.put<void>(`${this.URL_BASE}/${id}`, payload));
      await this.upsertLocal(usuarioActualizado);
    } catch (error) {
      console.error('No se pudo actualizar el usuario en la API:', error);
      throw error;
    }
  }

  async deleteUsuario(id: number): Promise<void> {
    try {
      await firstValueFromWithTimeout(this.http.delete<void>(`${this.URL_BASE}/${id}`));
      this.removeLocal(id);
      this.desmarcarEliminado(id);
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 404) {
        this.removeLocal(id);
        this.desmarcarEliminado(id);
        return;
      }

      console.error('No se pudo eliminar el usuario en la API:', error);
      throw error;
    }
  }

  private getLocal(): any[] {
    const raw = localStorage.getItem(this.STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  }

  private saveLocal(usuarios: any[]): void {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(usuarios));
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
    this.saveEliminados(this.getEliminados().filter(item => Number(item) !== Number(id)));
  }

  private getLocalVisibles(): IUsuario[] {
    const eliminados = this.getEliminados();
    return this.getLocal()
      .filter(usuario => !eliminados.includes(Number(usuario.id)))
      .map(usuario => this.normalizarUsuarioUi(usuario));
  }

  private async upsertLocal(usuario: any): Promise<void> {
    const usuarioProtegido = await this.protegerUsuario(usuario);
    const usuarios = this.getLocal();
    const index = usuarios.findIndex(item => Number(item.id) === Number(usuarioProtegido.id));

    if (index >= 0) {
      usuarios[index] = { ...usuarios[index], ...usuarioProtegido };
    } else {
      usuarios.push(usuarioProtegido);
    }

    this.saveLocal(usuarios);
  }

  private removeLocal(id: number): void {
    const usuarios = this.getLocal().filter(item => Number(item.id) !== Number(id));
    this.saveLocal(usuarios);
  }

  private fusionarConLocal(usuariosRemotos: IUsuario[]): IUsuario[] {
    const eliminados = this.getEliminados();
    const usuariosLocales = this.getLocalVisibles();
    const remotosVisibles = usuariosRemotos.filter(usuario => !eliminados.includes(Number(usuario.id)));
    const fusionados = remotosVisibles.map(usuario => this.fusionarUsuario(usuario));
    const idsFusionados = new Set(fusionados.map(usuario => Number(usuario.id)));
    const correosFusionados = new Set(fusionados.map(usuario => (usuario.correo ?? '').trim().toLowerCase()));
    const soloLocales = usuariosLocales.filter(usuario =>
      !idsFusionados.has(Number(usuario.id)) &&
      !correosFusionados.has((usuario.correo ?? '').trim().toLowerCase())
    );

    return [...fusionados, ...soloLocales];
  }

  private fusionarUsuario(usuario: any): any {
    const usuariosLocales = this.getLocal();
    const usuarioLocal = usuariosLocales.find((item: any) =>
      Number(item.id) === Number(usuario.id) ||
      ((item?.correo ?? '').trim().toLowerCase() === (usuario?.correo ?? '').trim().toLowerCase())
    );

    if (!usuarioLocal) {
      return this.normalizarUsuarioUi(usuario);
    }

    return this.normalizarUsuarioUi({
      ...usuario,
      ...usuarioLocal,
      id: usuarioLocal.id || usuario.id,
      idUsuario: usuarioLocal.idUsuario || usuario.idUsuario,
      clave: usuarioLocal.clave ?? usuario.clave,
      fechaNacimiento: usuarioLocal.fechaNacimiento ?? usuario.fechaNacimiento,
      creadoEn: usuarioLocal.creadoEn ?? usuario.creadoEn
    });
  }

  private desdeApi(usuario: any): IUsuario {
    const id = Number(usuario?.idUsuario ?? usuario?.id ?? 0);
    const nombres = usuario?.nombres ?? '';
    const apellidos = usuario?.apellidos ?? '';

    return this.normalizarUsuarioUi({
      id,
      idUsuario: id,
      credencial: usuario?.credencial ?? '',
      usuarioNombre: `${nombres} ${apellidos}`.trim() || usuario?.usuarioNombre || usuario?.correo || '',
      nombres,
      apellidos,
      cedula: revelarCedula(usuario?.cedula ?? ''),
      correo: usuario?.correo ?? '',
      telefono: usuario?.telefono ?? null,
      edad: this.calcularEdad(usuario?.fechaNacimiento),
      rol: this.rolBackendAUi(usuario?.rol),
      estado: usuario?.estado ?? 'activo',
      clave: usuario?.clave ?? '',
      fechaNacimiento: usuario?.fechaNacimiento ?? '',
      creadoEn: usuario?.creadoEn,
      actualizadoEn: usuario?.actualizadoEn,
      seccion: usuario?.seccion ?? null,
      tokenActivo: usuario?.tokenActivo ?? null
    });
  }

  private async paraApi(usuario: any): Promise<any> {
    const normalizado = this.normalizarUsuarioUi(usuario);
    const partesNombre = this.separarNombre(normalizado.usuarioNombre);
    const correo = (normalizado.correo ?? '').trim().toLowerCase();
    const id = Number(normalizado.idUsuario ?? normalizado.id) || 0;

    return {
      idUsuario: id,
      credencial: normalizado.credencial || this.generarCredencial(correo),
      nombres: normalizado.nombres || partesNombre.nombres,
      apellidos: normalizado.apellidos || partesNombre.apellidos,
      cedula: protegerCedula(normalizado.cedula || this.generarCedula()),
      correo,
      telefono: normalizado.telefono || null,
      fechaNacimiento: this.formatearFechaDateOnly(normalizado.fechaNacimiento),
      seccion: normalizado.seccion || null,
      clave: await protegerClave(normalizado.clave || ''),
      rol: this.rolUiABackend(normalizado.rol),
      estado: normalizado.estado || 'activo',
      tokenActivo: normalizado.tokenActivo || null
    };
  }

  private normalizarUsuarioUi(usuario: any): IUsuario {
    const id = Number(usuario?.idUsuario ?? usuario?.id ?? 0);
    const rol = this.rolBackendAUi(usuario?.rol);
    const fechaNacimiento = usuario?.fechaNacimiento ?? '';

    return {
      ...usuario,
      id,
      idUsuario: id,
      usuarioNombre: usuario?.usuarioNombre || `${usuario?.nombres ?? ''} ${usuario?.apellidos ?? ''}`.trim(),
      correo: (usuario?.correo ?? '').trim().toLowerCase(),
      cedula: revelarCedula(usuario?.cedula ?? ''),
      edad: Number(usuario?.edad) || this.calcularEdad(fechaNacimiento) || 0,
      rol,
      fechaNacimiento
    };
  }

  private separarNombre(nombreCompleto: string): { nombres: string; apellidos: string } {
    const partes = (nombreCompleto ?? '').trim().split(/\s+/).filter(Boolean);

    if (partes.length === 0) {
      return { nombres: 'Usuario', apellidos: 'Biblioteca' };
    }

    if (partes.length === 1) {
      return { nombres: partes[0], apellidos: 'Biblioteca' };
    }

    return {
      nombres: partes.slice(0, -1).join(' '),
      apellidos: partes.slice(-1).join(' ')
    };
  }

  private rolUiABackend(rol: string | null | undefined): string {
    switch ((rol ?? '').trim().toLowerCase()) {
      case 'admin':
      case 'administracion':
        return 'administracion';
      case 'vendedor':
      case 'maestro':
        return 'maestro';
      case 'cliente':
      case 'estudiante':
      default:
        return 'estudiante';
    }
  }

  private rolBackendAUi(rol: string | null | undefined): string {
    switch ((rol ?? '').trim().toLowerCase()) {
      case 'administracion':
      case 'admin':
        return 'administracion';
      case 'maestro':
      case 'vendedor':
        return 'maestro';
      case 'estudiante':
      case 'cliente':
        return 'estudiante';
      default:
        return rol || 'estudiante';
    }
  }

  private formatearFechaDateOnly(fecha: Date | string | null | undefined): string | null {
    if (!fecha) {
      return null;
    }

    if (typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      return fecha;
    }

    const fechaObj = new Date(fecha);
    return Number.isNaN(fechaObj.getTime()) ? null : fechaObj.toISOString().split('T')[0];
  }

  private calcularEdad(fecha: Date | string | null | undefined): number {
    const fechaDateOnly = this.formatearFechaDateOnly(fecha);
    if (!fechaDateOnly) {
      return 0;
    }

    const nacimiento = new Date(fechaDateOnly);
    const hoy = new Date();
    let edad = hoy.getFullYear() - nacimiento.getFullYear();

    if (hoy.getMonth() < nacimiento.getMonth() ||
      (hoy.getMonth() === nacimiento.getMonth() && hoy.getDate() < nacimiento.getDate())) {
      edad--;
    }

    return edad >= 0 ? edad : 0;
  }

  private generarCredencial(correo: string): string {
    const alias = correo.split('@')[0]?.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
    return alias ? `${alias}${Date.now().toString().slice(-4)}` : `usr${Date.now().toString().slice(-8)}`;
  }

  private generarCedula(): string {
    return `AUTO${Date.now().toString().slice(-12)}`;
  }

  private async protegerUsuario(usuario: any): Promise<any> {
    return {
      ...usuario,
      cedula: protegerCedula(usuario?.cedula ?? ''),
      clave: await protegerClave(usuario?.clave ?? '')
    };
  }
}
