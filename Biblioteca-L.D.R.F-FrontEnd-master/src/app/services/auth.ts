import { Injectable, inject } from '@angular/core';
import { CarritoService } from './carrito';
import { buildApiUrl, fetchWithTimeout, isApiTimeoutError } from './api';
import { claveCoincide, protegerCedula, protegerClave, revelarCedula } from './proteccion-datos';

interface IAuthSessionUser {
  email: string;
  source: 'local';
  token?: string;
}

interface IAuthBackendUser {
  id: number;
  correo?: string;
  usuarioNombre?: string;
  nombres?: string;
  apellidos?: string;
  cedula?: string;
  credencial?: string;
  telefono?: string | null;
  fechaNacimiento?: string | Date | null;
  seccion?: string | null;
  rol?: string;
  estado?: string;
  clave?: string;
  tokenActivo?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  public usuarioActual: IAuthSessionUser | null = null;
  public usuarioBackend: IAuthBackendUser | null = null;

  private carritoService = inject(CarritoService);
  private readonly AUTH_STORAGE_KEY = 'auth_local_session';
  private readonly USERS_STORAGE_KEY = 'usuarios_local';
  private readonly SESSION_TOKEN_PREFIX = 'session:v1:';
  private readonly SESSION_TIMEOUT_MS = 5 * 60 * 1000;
  private readonly SESSION_SYNC_MS = 60 * 1000;
  private currentSessionToken = '';
  private inactivityTimer: number | null = null;
  private lastSessionSync = 0;
  private usuarioApiActualRaw: any | null = null;
  private activityListenersRegistered = false;

  constructor() {
    const sesionLocal = this.obtenerSesionLocal();
    if (sesionLocal) {
      this.usuarioActual = sesionLocal;
      this.currentSessionToken = sesionLocal.token ?? '';
      this.iniciarControlInactividad();
    }
  }

  async login(correo: string, clave: string) {
    const correoNormalizado = correo.trim().toLowerCase();

    if (this.esCorreoLegacyBloqueado(correoNormalizado)) {
      return Promise.reject(new Error('Este acceso demo ya no está habilitado. Usa un usuario creado en Gestión de Empleados.'));
    }

    const usuarioAutenticado = await this.autenticarUsuarioApp(correoNormalizado, clave);
    if (!usuarioAutenticado) {
      throw new Error('Credenciales inválidas');
    }

    const usuarioRaw = await this.obtenerUsuarioApiRaw(correoNormalizado).catch(() => null);
    this.usuarioApiActualRaw = usuarioRaw;
    const tokenActivo = usuarioRaw ? usuarioRaw.tokenActivo : usuarioAutenticado.tokenActivo;
    if (this.esSesionActivaDeOtro(tokenActivo)) {
      throw new Error('Este usuario ya tiene una sesion activa. Cierra la otra sesion o espera 5 minutos sin actividad.');
    }

    const sessionToken = this.generarTokenSesion();
    const tokenActivoNuevo = this.crearTokenActivo(sessionToken);

    if (usuarioRaw) {
      await this.actualizarTokenActivoRaw(usuarioRaw, tokenActivoNuevo);
      this.usuarioApiActualRaw = { ...usuarioRaw, tokenActivo: tokenActivoNuevo };
    }

    this.currentSessionToken = sessionToken;
    this.usuarioActual = {
      email: correoNormalizado,
      source: 'local',
      token: sessionToken
    };
    this.guardarSesionLocal(this.usuarioActual);

    const usuario = await this.obtenerUsuarioBackend(correoNormalizado);
    this.usuarioBackend = usuario ?? {
        id: Number(usuarioAutenticado.id) || 0,
        correo: correoNormalizado,
        rol: this.rolBackendAUi(usuarioAutenticado.rol)
    };
    this.usuarioBackend.tokenActivo = tokenActivoNuevo;
    this.iniciarControlInactividad();

    return {
      userCredential: null,
      rol: this.rolBackendAUi(this.usuarioBackend.rol ?? usuarioAutenticado.rol ?? this.inferirRol(correoNormalizado)),
      usuario: this.usuarioBackend
    };
  }

  async logout() {
    const correo = this.usuarioActual?.email;
    await this.limpiarTokenActivo();
    if (correo) {
      this.limpiarTokenLocal(correo);
    }
    this.usuarioActual = null;
    this.usuarioBackend = null;
    this.usuarioApiActualRaw = null;
    this.currentSessionToken = '';
    this.detenerControlInactividad();
    this.carritoService.limpiar();
    this.eliminarSesionLocal();
  }

  getUsuario() {
    return this.usuarioActual;
  }

  isLoggedIn(): boolean {
    return this.usuarioActual !== null;
  }

  getUsuarioBackend() {
    return this.usuarioBackend;
  }

  async cargarUsuarioBackendActual(): Promise<IAuthBackendUser | null> {
    const correo = this.usuarioActual?.email;
    if (!correo) {
      return null;
    }

    const usuario = await this.obtenerUsuarioBackend(correo);
    this.usuarioBackend = usuario;
    return usuario;
  }

  private async obtenerUsuarioBackend(correo: string): Promise<IAuthBackendUser | null> {
    const correoNormalizado = correo.trim().toLowerCase();

    try {
      const response = await fetchWithTimeout(buildApiUrl('/Usuario'));

      if (!response.ok) {
        return this.obtenerUsuarioFallback(correoNormalizado);
      }

      const usuarios = await response.json();
      const usuario = (usuarios ?? []).find((item: any) =>
        (item?.correo ?? '').trim().toLowerCase() === correoNormalizado
      );

      if (!usuario) {
        return this.obtenerUsuarioFallback(correoNormalizado);
      }

      const usuarioNormalizado = {
        id: Number(usuario?.idUsuario ?? usuario?.id) || 0,
        correo: usuario?.correo,
        usuarioNombre: usuario?.usuarioNombre,
        nombres: usuario?.nombres,
        apellidos: usuario?.apellidos,
        cedula: revelarCedula(usuario?.cedula),
        credencial: usuario?.credencial,
        telefono: usuario?.telefono ?? null,
        fechaNacimiento: usuario?.fechaNacimiento ?? null,
        seccion: usuario?.seccion ?? null,
        rol: this.rolBackendAUi(usuario?.rol),
        estado: usuario?.estado,
        clave: usuario?.clave,
        tokenActivo: usuario?.tokenActivo ?? null
      };

      await this.upsertUsuarioLocal(usuarioNormalizado);
      return usuarioNormalizado;
    } catch (error) {
      if (isApiTimeoutError(error)) {
        console.warn('La API demoró demasiado al consultar el usuario. Se usarán datos locales.');
      }

      console.warn('No se pudo obtener el usuario desde la API:', error);
      return this.obtenerUsuarioFallback(correoNormalizado);
    }
  }

  private async autenticarUsuarioLocal(correo: string, clave: string): Promise<IAuthBackendUser | null> {
    if (this.esCorreoLegacyBloqueado(correo)) {
      return null;
    }

    const demo = this.obtenerCredencialesDemo(correo);
    if (demo && await claveCoincide(clave, demo.clave)) {
      return demo;
    }

    const usuariosLocales = this.obtenerUsuariosLocales();
    let usuarioLocal: any = null;
    for (const item of usuariosLocales) {
      if ((item?.correo ?? '').trim().toLowerCase() === correo && await claveCoincide(clave, item?.clave)) {
        usuarioLocal = item;
        break;
      }
    }

    if (usuarioLocal) {
      const usuarioNormalizado = {
        id: Number(usuarioLocal.id) || 0,
        correo: usuarioLocal.correo,
        usuarioNombre: usuarioLocal.usuarioNombre,
        nombres: usuarioLocal.nombres,
        apellidos: usuarioLocal.apellidos,
        cedula: revelarCedula(usuarioLocal.cedula),
        credencial: usuarioLocal.credencial,
        telefono: usuarioLocal.telefono ?? null,
        fechaNacimiento: usuarioLocal.fechaNacimiento ?? null,
        seccion: usuarioLocal.seccion ?? null,
        rol: this.rolBackendAUi(usuarioLocal.rol),
        estado: usuarioLocal.estado,
        clave: usuarioLocal.clave,
        tokenActivo: usuarioLocal.tokenActivo ?? null
      };
      await this.upsertUsuarioLocal(usuarioNormalizado);
      return usuarioNormalizado;
    }

    try {
      const response = await fetchWithTimeout(buildApiUrl('/Usuario'));
      if (!response.ok) {
        return null;
      }

      const usuariosApi = await response.json();
      let usuarioApi: any = null;
      for (const item of usuariosApi ?? []) {
        if ((item?.correo ?? '').trim().toLowerCase() === correo && await claveCoincide(clave, item?.clave)) {
          usuarioApi = item;
          break;
        }
      }

      if (!usuarioApi) {
        return null;
      }

      const usuarioNormalizado = {
        id: Number(usuarioApi.idUsuario ?? usuarioApi.id) || 0,
        correo: usuarioApi.correo,
        usuarioNombre: usuarioApi.usuarioNombre,
        nombres: usuarioApi.nombres,
        apellidos: usuarioApi.apellidos,
        cedula: revelarCedula(usuarioApi.cedula),
        credencial: usuarioApi.credencial,
        telefono: usuarioApi.telefono ?? null,
        fechaNacimiento: usuarioApi.fechaNacimiento ?? null,
        seccion: usuarioApi.seccion ?? null,
        rol: this.rolBackendAUi(usuarioApi.rol),
        estado: usuarioApi.estado,
        clave: usuarioApi.clave,
        tokenActivo: usuarioApi.tokenActivo ?? null
      };

      await this.upsertUsuarioLocal(usuarioNormalizado);
      return usuarioNormalizado;
    } catch (error) {
      if (isApiTimeoutError(error)) {
        console.warn('La API demoró demasiado durante la autenticación. Se usará el modo local.');
        return null;
      }

      console.warn('No se pudo autenticar el usuario desde la API:', error);
      return null;
    }
  }

  private async autenticarUsuarioApp(correo: string, clave: string): Promise<IAuthBackendUser | null> {
    const usuarioLocal = await this.autenticarUsuarioLocal(correo, clave);
    if (usuarioLocal) {
      return usuarioLocal;
    }

    return null;
  }

  private obtenerUsuarioFallback(correo: string): IAuthBackendUser | null {
    if (this.esCorreoLegacyBloqueado(correo)) {
      return null;
    }

    const demo = this.obtenerCredencialesDemo(correo);
    if (demo) {
      return {
        id: demo.id,
        correo: demo.correo,
        rol: demo.rol,
        tokenActivo: demo.tokenActivo ?? null
      };
    }

    const usuariosLocales = this.obtenerUsuariosLocales();
    const usuarioLocal = usuariosLocales.find((item: any) =>
      (item?.correo ?? '').trim().toLowerCase() === correo
    );

    if (!usuarioLocal) {
      return null;
    }

      return {
        id: Number(usuarioLocal.id) || 0,
        correo: usuarioLocal.correo,
        usuarioNombre: usuarioLocal.usuarioNombre,
        nombres: usuarioLocal.nombres,
        apellidos: usuarioLocal.apellidos,
        cedula: revelarCedula(usuarioLocal.cedula),
        credencial: usuarioLocal.credencial,
        telefono: usuarioLocal.telefono ?? null,
        fechaNacimiento: usuarioLocal.fechaNacimiento ?? null,
        seccion: usuarioLocal.seccion ?? null,
        rol: this.rolBackendAUi(usuarioLocal.rol),
        estado: usuarioLocal.estado,
        clave: usuarioLocal.clave,
        tokenActivo: usuarioLocal.tokenActivo ?? null
      };
  }

  private obtenerCredencialesDemo(correo: string): IAuthBackendUser | null {
    const usuariosDemo: Record<string, IAuthBackendUser> = {
      'admin@biblioteca.com': { id: 1, correo: 'admin@biblioteca.com', rol: 'administracion', clave: 'admin123' }
    };

    return usuariosDemo[correo] ?? null;
  }

  private esCorreoLegacyBloqueado(correo: string): boolean {
    const correosLegacyBloqueados = [
      'vendedor@tienda.com',
      'cliente@tienda.com'
    ];

    return correosLegacyBloqueados.includes(correo.trim().toLowerCase());
  }

  private inferirRol(correo: string): string {
    if (correo.includes('admin')) {
      return 'administracion';
    }

    if (correo.includes('maestro') || correo.includes('vendedor')) {
      return 'maestro';
    }

    return 'estudiante';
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

  private guardarSesionLocal(usuario: IAuthSessionUser): void {
    localStorage.setItem(this.AUTH_STORAGE_KEY, JSON.stringify(usuario));
  }

  private obtenerUsuariosLocales(): any[] {
    const raw = localStorage.getItem(this.USERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  }

  private guardarUsuariosLocales(usuarios: any[]): void {
    localStorage.setItem(this.USERS_STORAGE_KEY, JSON.stringify(usuarios));
  }

  private async upsertUsuarioLocal(usuario: IAuthBackendUser): Promise<void> {
    const usuarioProtegido = {
      ...usuario,
      cedula: protegerCedula(usuario.cedula),
      clave: await protegerClave(usuario.clave)
    };
    const usuarios = this.obtenerUsuariosLocales();
    const index = usuarios.findIndex((item: any) =>
      Number(item.id) === Number(usuarioProtegido.id) ||
      (item?.correo ?? '').trim().toLowerCase() === (usuarioProtegido.correo ?? '').trim().toLowerCase()
    );

    if (index >= 0) {
      usuarios[index] = { ...usuarios[index], ...usuarioProtegido };
    } else {
      usuarios.push(usuarioProtegido);
    }

    this.guardarUsuariosLocales(usuarios);
  }

  private obtenerSesionLocal(): IAuthSessionUser | null {
    const raw = localStorage.getItem(this.AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  }

  private eliminarSesionLocal(): void {
    localStorage.removeItem(this.AUTH_STORAGE_KEY);
  }

  private limpiarTokenLocal(correo: string): void {
    const correoNormalizado = correo.trim().toLowerCase();
    const usuarios = this.obtenerUsuariosLocales();
    const usuariosActualizados = usuarios.map((usuario: any) => {
      const correoUsuario = (usuario?.correo ?? '').trim().toLowerCase();
      return correoUsuario === correoNormalizado ? { ...usuario, tokenActivo: null } : usuario;
    });

    this.guardarUsuariosLocales(usuariosActualizados);
  }

  private async obtenerUsuarioApiRaw(correo: string): Promise<any | null> {
    const response = await fetchWithTimeout(buildApiUrl('/Usuario'));
    if (!response.ok) {
      return null;
    }

    const usuarios = await response.json();
    return (usuarios ?? []).find((item: any) =>
      (item?.correo ?? '').trim().toLowerCase() === correo.trim().toLowerCase()
    ) ?? null;
  }

  private crearPayloadUsuarioApi(usuario: any, tokenActivo: string | null): any {
    const id = Number(usuario?.idUsuario ?? usuario?.id ?? 0);
    return {
      idUsuario: id,
      credencial: usuario?.credencial ?? '',
      nombres: usuario?.nombres ?? '',
      apellidos: usuario?.apellidos ?? '',
      cedula: protegerCedula(usuario?.cedula ?? ''),
      correo: (usuario?.correo ?? '').trim().toLowerCase(),
      telefono: usuario?.telefono ?? null,
      fechaNacimiento: this.formatearFechaDateOnly(usuario?.fechaNacimiento),
      seccion: usuario?.seccion ?? null,
      clave: usuario?.clave ?? '',
      rol: this.rolBackendAUi(usuario?.rol),
      estado: usuario?.estado ?? 'activo',
      tokenActivo
    };
  }

  private async actualizarTokenActivoRaw(usuarioRaw: any, tokenActivo: string | null, keepalive = false): Promise<void> {
    const id = Number(usuarioRaw?.idUsuario ?? usuarioRaw?.id ?? 0);
    if (!id) {
      return;
    }

    await fetch(buildApiUrl(`/Usuario/${id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(this.crearPayloadUsuarioApi(usuarioRaw, tokenActivo)),
      keepalive
    });
  }

  private async limpiarTokenActivo(): Promise<void> {
    const token = this.currentSessionToken || this.usuarioActual?.token || '';
    const correo = this.usuarioActual?.email;
    if (!token || !correo) {
      return;
    }

    const usuarioRaw = this.usuarioApiActualRaw ?? await this.obtenerUsuarioApiRaw(correo).catch(() => null);
    if (!usuarioRaw || !this.tokenPerteneceASesionActual(usuarioRaw.tokenActivo, token)) {
      return;
    }

    await this.actualizarTokenActivoRaw(usuarioRaw, null).catch(error =>
      console.warn('No se pudo limpiar el token activo:', error)
    );
  }

  private limpiarTokenActivoAlCerrar = (): void => {
    const token = this.currentSessionToken || this.usuarioActual?.token || '';
    const usuarioRaw = this.usuarioApiActualRaw;
    if (!token || !usuarioRaw || !this.tokenPerteneceASesionActual(usuarioRaw.tokenActivo, token)) {
      return;
    }

    this.actualizarTokenActivoRaw(usuarioRaw, null, true).catch(() => undefined);
  };

  private iniciarControlInactividad(): void {
    if (!this.usuarioActual) {
      return;
    }

    if (!this.activityListenersRegistered) {
      ['click', 'keydown', 'mousemove', 'scroll', 'touchstart'].forEach(evento =>
        window.addEventListener(evento, this.registrarActividad, { passive: true })
      );
      window.addEventListener('beforeunload', this.limpiarTokenActivoAlCerrar);
      this.activityListenersRegistered = true;
    }

    this.registrarActividad();
  }

  private detenerControlInactividad(): void {
    if (this.inactivityTimer) {
      window.clearTimeout(this.inactivityTimer);
      this.inactivityTimer = null;
    }

    if (this.activityListenersRegistered) {
      ['click', 'keydown', 'mousemove', 'scroll', 'touchstart'].forEach(evento =>
        window.removeEventListener(evento, this.registrarActividad)
      );
      window.removeEventListener('beforeunload', this.limpiarTokenActivoAlCerrar);
      this.activityListenersRegistered = false;
    }
  }

  private registrarActividad = (): void => {
    if (!this.usuarioActual || !this.currentSessionToken) {
      return;
    }

    if (this.inactivityTimer) {
      window.clearTimeout(this.inactivityTimer);
    }

    this.inactivityTimer = window.setTimeout(() => {
      this.logout().catch(error => console.warn('No se pudo cerrar la sesion inactiva:', error));
    }, this.SESSION_TIMEOUT_MS);

    const ahora = Date.now();
    if (ahora - this.lastSessionSync >= this.SESSION_SYNC_MS) {
      this.lastSessionSync = ahora;
      this.renovarTokenActivo().catch(error => console.warn('No se pudo renovar token activo:', error));
    }
  };

  private async renovarTokenActivo(): Promise<void> {
    const token = this.currentSessionToken || this.usuarioActual?.token || '';
    const correo = this.usuarioActual?.email;
    if (!token || !correo) {
      return;
    }

    const usuarioRaw = this.usuarioApiActualRaw ?? await this.obtenerUsuarioApiRaw(correo);
    if (!usuarioRaw || !this.tokenPerteneceASesionActual(usuarioRaw.tokenActivo, token)) {
      return;
    }

    const tokenActivo = this.crearTokenActivo(token);
    await this.actualizarTokenActivoRaw(usuarioRaw, tokenActivo);
    this.usuarioApiActualRaw = { ...usuarioRaw, tokenActivo };
    if (this.usuarioBackend) {
      this.usuarioBackend.tokenActivo = tokenActivo;
    }
  }

  private generarTokenSesion(): string {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  }

  private crearTokenActivo(token: string): string {
    return `${this.SESSION_TOKEN_PREFIX}${token}:${Date.now()}`;
  }

  private parseTokenActivo(tokenActivo: string | null | undefined): { token: string; timestamp: number } | null {
    const valor = (tokenActivo ?? '').trim();
    if (!valor.startsWith(this.SESSION_TOKEN_PREFIX)) {
      return null;
    }

    const partes = valor.slice(this.SESSION_TOKEN_PREFIX.length).split(':');
    const timestamp = Number(partes[1]);
    if (!partes[0] || Number.isNaN(timestamp)) {
      return null;
    }

    return { token: partes[0], timestamp };
  }

  private esSesionActivaDeOtro(tokenActivo: string | null | undefined): boolean {
    const sesion = this.parseTokenActivo(tokenActivo);
    if (!sesion) {
      return false;
    }

    const sigueVigente = Date.now() - sesion.timestamp < this.SESSION_TIMEOUT_MS;
    return sigueVigente && sesion.token !== this.currentSessionToken;
  }

  private tokenPerteneceASesionActual(tokenActivo: string | null | undefined, token: string): boolean {
    const sesion = this.parseTokenActivo(tokenActivo);
    return !!sesion && sesion.token === token;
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
}
