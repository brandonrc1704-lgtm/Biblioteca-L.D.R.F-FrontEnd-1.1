import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UsuariosService } from '../../../services/usuarios';
import { IUsuario } from '../../../../models/usuario.model';
import {
  IonContent, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton,
  IonList, IonItem, IonLabel, IonBadge, IonButton, IonIcon,
  IonModal, IonInput, IonSelect, IonSelectOption,
  AlertController, LoadingController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { eyeOffOutline, eyeOutline, searchOutline, trashOutline, personOutline, addOutline, createOutline } from 'ionicons/icons';

@Component({
  selector: 'app-gestion-usuarios',
  templateUrl: './gestion-usuarios.page.html',
  styleUrls: ['./gestion-usuarios.page.scss'],
  standalone: true,
  imports: [
    FormsModule,
    IonContent, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton,
    IonList, IonItem, IonLabel, IonBadge, IonButton, IonIcon,
    IonModal, IonInput, IonSelect, IonSelectOption
  ]
})
export class GestionUsuariosPage {

  private usuariosService = inject(UsuariosService);
  private alertController = inject(AlertController);
  private loadingController = inject(LoadingController);

  public usuarios: IUsuario[] = [];
  public busquedaUsuarios = '';

  public modalAbierto = false;
  public nuevoUsuario = {
    usuarioNombre: '',
    nombres: '',
    apellidos: '',
    cedula: '',
    telefono: '',
    credencial: '',
    correo: '',
    clave: '',
    rol: 'maestro',
    estado: 'activo',
    edad: null as number | null,
    fechaNacimiento: '',
    seccion: ''
  };

  public modalEditarAbierto = false;
  public usuarioEditando: IUsuario | null = null;
  private claveOriginalEditando = '';
  public mostrarClaveNuevo = false;
  public mostrarClaveEditar = false;

  constructor() {
    addIcons({ eyeOffOutline, eyeOutline, searchOutline, trashOutline, personOutline, addOutline, createOutline });
  }

  get empleados(): IUsuario[] {
    return this.usuariosFiltrados.filter(usuario => usuario.rol === 'administracion' || usuario.rol === 'maestro');
  }

  get clientes(): IUsuario[] {
    return this.usuariosFiltrados.filter(usuario => usuario.rol === 'estudiante');
  }

  get totalUsuarios(): number {
    return this.usuarios.length;
  }

  get totalAdmins(): number {
    return this.empleados.filter(usuario => usuario.rol === 'administracion').length;
  }

  get totalVendedores(): number {
    return this.empleados.filter(usuario => usuario.rol === 'maestro').length;
  }

  get totalClientes(): number {
    return this.clientes.length;
  }

  get usuariosFiltrados(): IUsuario[] {
    const termino = this.busquedaUsuarios.trim().toLowerCase();
    if (!termino) {
      return this.usuarios;
    }

    return this.usuarios.filter(usuario =>
      [
        usuario.usuarioNombre,
        usuario.nombres,
        usuario.apellidos,
        usuario.cedula,
        usuario.correo,
        usuario.telefono,
        usuario.credencial,
        usuario.seccion,
        usuario.rol
      ].some(valor => (valor ?? '').toString().toLowerCase().includes(termino))
    );
  }

  ionViewWillEnter() {
    this.cargarUsuarios();
  }

  async cargarUsuarios() {
    const loading = await this.loadingController.create({ message: 'Cargando usuarios...' });
    await loading.present();
    this.usuariosService.getUsuarios()
      .then((usuarios: IUsuario[]) => {
        this.usuarios = usuarios.map(usuario => ({
          ...usuario,
          id: Number(usuario.id) || 0,
          edad: Number(usuario.edad) || 0,
          fechaNacimiento: usuario.fechaNacimiento
            ? new Date(usuario.fechaNacimiento).toISOString().split('T')[0]
            : ''
        }));
      })
      .catch(error => console.error(error))
      .finally(() => loading.dismiss());
  }

  colorRol(rol: string): string {
    switch (rol) {
      case 'administracion': return 'danger';
      case 'maestro': return 'warning';
      default: return 'primary';
    }
  }

  abrirModal() {
    this.nuevoUsuario = this.crearUsuarioVacio();
    this.modalAbierto = true;
  }

  onFechaNacimientoChange(fechaNacimiento: string) {
    this.nuevoUsuario.fechaNacimiento = fechaNacimiento;
    this.nuevoUsuario.edad = this.calcularEdad(fechaNacimiento);
  }

  alternarClaveNuevo() {
    this.mostrarClaveNuevo = !this.mostrarClaveNuevo;
  }

  alternarClaveEditar() {
    this.mostrarClaveEditar = !this.mostrarClaveEditar;
  }

  usarCedulaComoClaveNuevo() {
    this.nuevoUsuario.clave = this.nuevoUsuario.cedula.trim();
  }

  usarCedulaComoClaveEditar() {
    if (!this.usuarioEditando) {
      return;
    }

    this.usuarioEditando.clave = (this.usuarioEditando.cedula ?? '').trim();
  }

  cerrarModal() {
    this.modalAbierto = false;
  }

  async guardarUsuario() {
    const {
      nombres,
      apellidos,
      cedula,
      telefono,
      credencial,
      correo,
      clave,
      rol,
      estado,
      edad,
      fechaNacimiento,
    } = this.nuevoUsuario;

    if (!nombres || !apellidos || !cedula || !correo || !clave || !rol || !estado || !edad || !fechaNacimiento) {
      const alert = await this.alertController.create({
        header: 'Campos incompletos',
        message: 'Completa nombres, apellidos, cedula, correo, contrasena, fecha de nacimiento, rol y estado.',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    if (rol !== 'administracion' && rol !== 'maestro') {
      const alert = await this.alertController.create({
        header: 'Rol no válido',
        message: 'Desde esta pantalla solo puedes registrar administracion o maestro.',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    const correoNormalizado = correo.trim().toLowerCase();
    const cedulaNormalizada = cedula.trim();
    const existeCorreo = this.usuarios.some(usuario =>
      (usuario.correo ?? '').trim().toLowerCase() === correoNormalizado
    );
    const existeCedula = this.usuarios.some(usuario =>
      (usuario.cedula ?? '').trim().toLowerCase() === cedulaNormalizada.toLowerCase()
    );

    if (existeCorreo) {
      const alert = await this.alertController.create({
        header: 'Correo duplicado',
        message: 'Ya existe un usuario registrado con ese correo.',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    if (existeCedula) {
      const alert = await this.alertController.create({
        header: 'Cedula duplicada',
        message: 'Ya existe un usuario registrado con esa cedula.',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    const loading = await this.loadingController.create({ message: 'Guardando...' });
    await loading.present();

    this.usuariosService.createUsuario({
      usuarioNombre: `${nombres} ${apellidos}`.trim(),
      nombres: nombres.trim(),
      apellidos: apellidos.trim(),
      cedula: cedulaNormalizada,
      telefono: telefono?.trim() || null,
      credencial: credencial?.trim() || '',
      correo: correoNormalizado,
      clave,
      rol,
      estado,
      edad: Number(edad) || 0,
      fechaNacimiento: new Date(fechaNacimiento).toISOString(),
      seccion: null,
      creadoEn: new Date().toISOString()
    })
      .then(() => { this.cerrarModal(); this.cargarUsuarios(); })
      .catch(error => console.error(error))
      .finally(() => loading.dismiss());
  }

  private calcularEdad(fechaNacimiento: string): number | null {
    if (!fechaNacimiento) {
      return null;
    }

    const nacimiento = new Date(fechaNacimiento);
    if (Number.isNaN(nacimiento.getTime())) {
      return null;
    }

    const hoy = new Date();
    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const mesActual = hoy.getMonth();
    const diaActual = hoy.getDate();
    const mesNacimiento = nacimiento.getMonth();
    const diaNacimiento = nacimiento.getDate();

    if (mesActual < mesNacimiento || (mesActual === mesNacimiento && diaActual < diaNacimiento)) {
      edad--;
    }

    return edad >= 0 ? edad : null;
  }

  // ── EDITAR USUARIO ─────────────────────────────
  abrirModalEditar(usuario: IUsuario) {
    this.claveOriginalEditando = usuario.clave ?? '';
    this.usuarioEditando = {
      ...usuario,
      correo: (usuario.correo ?? '').trim().toLowerCase(),
      clave: '',
      fechaNacimiento: usuario.fechaNacimiento
        ? new Date(usuario.fechaNacimiento).toISOString().split('T')[0]
        : ''
    };
    this.modalEditarAbierto = true;
    this.mostrarClaveEditar = false;
  }

  onFechaNacimientoEditarChange(fechaNacimiento: string) {
    if (!this.usuarioEditando) {
      return;
    }

    this.usuarioEditando.fechaNacimiento = fechaNacimiento;
    this.usuarioEditando.edad = this.calcularEdad(fechaNacimiento) ?? 0;
  }

  cerrarModalEditar() {
    this.modalEditarAbierto = false;
    this.usuarioEditando = null;
    this.claveOriginalEditando = '';
    this.mostrarClaveEditar = false;
  }

  async guardarRol() {
    if (!this.usuarioEditando) return;

    if (!['administracion', 'maestro', 'estudiante'].includes(this.usuarioEditando.rol)) {
      const alert = await this.alertController.create({
        header: 'Rol no válido',
        message: 'En gestión de usuarios solo se permiten roles administracion, maestro o estudiante.',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    const correoNormalizado = (this.usuarioEditando.correo ?? '').trim().toLowerCase();
    const cedulaNormalizada = (this.usuarioEditando.cedula ?? '').trim();
    const nombres = (this.usuarioEditando.nombres ?? '').trim();
    const apellidos = (this.usuarioEditando.apellidos ?? '').trim();

    if (!nombres || !apellidos || !cedulaNormalizada || !correoNormalizado || !this.usuarioEditando.edad || !this.usuarioEditando.fechaNacimiento) {
      const alert = await this.alertController.create({
        header: 'Campos incompletos',
        message: 'Completa nombres, apellidos, cedula, correo, fecha de nacimiento y edad calculada.',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    const existeCorreo = this.usuarios.some(usuario =>
      Number(usuario.id) !== Number(this.usuarioEditando?.id) &&
      (usuario.correo ?? '').trim().toLowerCase() === correoNormalizado
    );
    const existeCedula = this.usuarios.some(usuario =>
      Number(usuario.id) !== Number(this.usuarioEditando?.id) &&
      (usuario.cedula ?? '').trim().toLowerCase() === cedulaNormalizada.toLowerCase()
    );

    if (existeCorreo) {
      const alert = await this.alertController.create({
        header: 'Correo duplicado',
        message: 'Ya existe otro usuario registrado con ese correo.',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    if (existeCedula) {
      const alert = await this.alertController.create({
        header: 'Cedula duplicada',
        message: 'Ya existe otro usuario registrado con esa cedula.',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    const loading = await this.loadingController.create({ message: 'Actualizando usuario...' });
    await loading.present();

    const usuarioActualizado: IUsuario = {
      ...this.usuarioEditando,
      usuarioNombre: `${nombres} ${apellidos}`.trim(),
      nombres,
      apellidos,
      cedula: cedulaNormalizada,
      correo: correoNormalizado,
      clave: this.usuarioEditando.clave?.trim() || this.claveOriginalEditando,
      telefono: this.usuarioEditando.telefono?.trim() || null,
      seccion: this.usuarioEditando.rol === 'estudiante' ? (this.usuarioEditando.seccion?.trim() || null) : null,
      fechaNacimiento: new Date(this.usuarioEditando.fechaNacimiento).toISOString()
    };

    this.usuariosService.updateUsuario(this.usuarioEditando.id, usuarioActualizado)
      .then(() => { this.cerrarModalEditar(); this.cargarUsuarios(); })
      .catch(error => {
        console.error(error);
        this.mostrarAlerta('No se pudo actualizar', 'El usuario no se actualizo en la base de datos. Revisa que la API este encendida.');
      })
      .finally(() => loading.dismiss());
  }

  // ── ELIMINAR ───────────────────────────────────
  async eliminar(usuario: IUsuario) {
    const alert = await this.alertController.create({
      header: 'Confirmar',
      message: `¿Eliminar usuario "${usuario.usuarioNombre}"?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar', role: 'destructive',
          handler: async () => {
            try {
              await this.usuariosService.deleteUsuario(usuario.id);
              await this.cargarUsuarios();
            } catch (error) {
              console.error(error);
              await this.mostrarErrorEliminar('No se pudo eliminar el usuario en la base de datos.');
            }
          }
        }
      ]
    });
    await alert.present();
  }

  private async mostrarErrorEliminar(message: string) {
    const alert = await this.alertController.create({
      header: 'No se pudo eliminar',
      message,
      buttons: ['OK']
    });
    await alert.present();
  }

  private async mostrarAlerta(header: string, message: string) {
    const alert = await this.alertController.create({
      header,
      message,
      buttons: ['OK']
    });
    await alert.present();
  }

  private crearUsuarioVacio() {
    return {
      usuarioNombre: '',
      nombres: '',
      apellidos: '',
      cedula: '',
      telefono: '',
      credencial: '',
      correo: '',
      clave: '',
      rol: 'maestro',
      estado: 'activo',
      edad: null as number | null,
      fechaNacimiento: '',
      seccion: ''
    };
    this.mostrarClaveNuevo = false;
  }
}
