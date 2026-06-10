import { Injectable, inject } from '@angular/core';
import { CarritoService } from './carrito';
import { buildApiUrl, fetchWithTimeout, isApiTimeoutError } from './api';

interface IAuthSessionUser {
  email: string;
  source: 'local';
}

interface IAuthBackendUser {
  id: number;
  correo?: string;
  usuarioNombre?: string;
  nombres?: string;
  apellidos?: string;
  cedula?: string;
  rol?: string;
  clave?: string;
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

  constructor() {
    const sesionLocal = this.obtenerSesionLocal();
    if (sesionLocal) {
      this.usuarioActual = sesionLocal;
    }
  }

  login(correo: string, clave: string) {
    const correoNormalizado = correo.trim().toLowerCase();

    if (this.esCorreoLegacyBloqueado(correoNormalizado)) {
      return Promise.reject(new Error('Este acceso demo ya no está habilitado. Usa un usuario creado en Gestión de Empleados.'));
    }

    return this.autenticarUsuarioApp(correoNormalizado, clave)
      .then(async (usuarioAutenticado) => {
        if (!usuarioAutenticado) {
          throw new Error('Credenciales inválidas');
        }

        this.usuarioActual = {
          email: correoNormalizado,
          source: 'local'
        };
        this.guardarSesionLocal(this.usuarioActual);

      const usuario = await this.obtenerUsuarioBackend(correoNormalizado);
      this.usuarioBackend = usuario ?? {
        id: Number(usuarioAutenticado.id) || 0,
        correo: correoNormalizado,
          rol: this.rolBackendAUi(usuarioAutenticado.rol)
      };

        return {
          userCredential: null,
          rol: this.rolBackendAUi(this.usuarioBackend.rol ?? usuarioAutenticado.rol ?? this.inferirRol(correoNormalizado)),
          usuario: this.usuarioBackend
        };
      });
  }

  logout() {
    this.usuarioActual = null;
    this.usuarioBackend = null;
    this.carritoService.limpiar();
    this.eliminarSesionLocal();

    return Promise.resolve();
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
        cedula: usuario?.cedula,
        rol: this.rolBackendAUi(usuario?.rol),
        clave: usuario?.clave
      };

      this.upsertUsuarioLocal(usuarioNormalizado);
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
    if (demo && demo.clave === clave) {
      return demo;
    }

    const usuariosLocales = this.obtenerUsuariosLocales();
    const usuarioLocal = usuariosLocales.find((item: any) =>
      (item?.correo ?? '').trim().toLowerCase() === correo &&
      (item?.clave ?? '') === clave
    );

    if (usuarioLocal) {
      return {
        id: Number(usuarioLocal.id) || 0,
        correo: usuarioLocal.correo,
        usuarioNombre: usuarioLocal.usuarioNombre,
        nombres: usuarioLocal.nombres,
        apellidos: usuarioLocal.apellidos,
        cedula: usuarioLocal.cedula,
        rol: this.rolBackendAUi(usuarioLocal.rol),
        clave: usuarioLocal.clave
      };
    }

    try {
      const response = await fetchWithTimeout(buildApiUrl('/Usuario'));
      if (!response.ok) {
        return null;
      }

      const usuariosApi = await response.json();
      const usuarioApi = (usuariosApi ?? []).find((item: any) =>
        (item?.correo ?? '').trim().toLowerCase() === correo &&
        (item?.clave ?? '') === clave
      );

      if (!usuarioApi) {
        return null;
      }

      const usuarioNormalizado = {
        id: Number(usuarioApi.idUsuario ?? usuarioApi.id) || 0,
        correo: usuarioApi.correo,
        usuarioNombre: usuarioApi.usuarioNombre,
        nombres: usuarioApi.nombres,
        apellidos: usuarioApi.apellidos,
        cedula: usuarioApi.cedula,
        rol: this.rolBackendAUi(usuarioApi.rol),
        clave: usuarioApi.clave
      };

      this.upsertUsuarioLocal(usuarioNormalizado);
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
        rol: demo.rol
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
        cedula: usuarioLocal.cedula,
        rol: this.rolBackendAUi(usuarioLocal.rol),
        clave: usuarioLocal.clave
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

  private upsertUsuarioLocal(usuario: IAuthBackendUser): void {
    const usuarios = this.obtenerUsuariosLocales();
    const index = usuarios.findIndex((item: any) =>
      Number(item.id) === Number(usuario.id) ||
      (item?.correo ?? '').trim().toLowerCase() === (usuario.correo ?? '').trim().toLowerCase()
    );

    if (index >= 0) {
      usuarios[index] = { ...usuarios[index], ...usuario };
    } else {
      usuarios.push(usuario);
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
}
