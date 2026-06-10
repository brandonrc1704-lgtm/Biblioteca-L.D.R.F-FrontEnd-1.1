import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth';
import { UsuariosService } from '../../services/usuarios';
import {
  AlertController,
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonTitle,
  IonToolbar,
  LoadingController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { eyeOffOutline, eyeOutline } from 'ionicons/icons';

@Component({
  selector: 'app-registro-cliente',
  templateUrl: './registro-cliente.page.html',
  styleUrls: ['./registro-cliente.page.scss'],
  standalone: true,
  imports: [
    FormsModule,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonInput,
    IonItem,
    IonLabel,
    IonTitle,
    IonToolbar
  ]
})
export class RegistroClientePage {
  private usuariosService = inject(UsuariosService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private loadingController = inject(LoadingController);
  private alertController = inject(AlertController);

  public correo = '';
  public nombres = '';
  public apellidos = '';
  public cedula = '';
  public telefono = '';
  public seccion = '';
  public fechaNacimiento = '';
  public edad: number | null = null;
  public mostrarClave = false;

  constructor() {
    addIcons({ eyeOffOutline, eyeOutline });
  }

  get claveAcceso(): string {
    return this.cedula.trim();
  }

  alternarMostrarClave() {
    this.mostrarClave = !this.mostrarClave;
  }

  onFechaNacimientoChange(fechaNacimiento: string) {
    this.fechaNacimiento = fechaNacimiento;
    this.edad = this.calcularEdad(fechaNacimiento);
  }

  async registrarCliente() {
    const correoNormalizado = this.correo.trim().toLowerCase();
    const clave = this.claveAcceso;
    const nombres = this.nombres.trim();
    const apellidos = this.apellidos.trim();
    const cedula = this.cedula.trim();
    const telefono = this.telefono.trim();
    const seccion = this.seccion.trim();
    const edad = this.calcularEdad(this.fechaNacimiento);
    let alertaPendiente: { header: string; message: string } | null = null;
    let redirigirADashboard = false;

    if (!nombres || !apellidos || !cedula || !correoNormalizado || !this.fechaNacimiento || edad === null) {
      await this.mostrarAlerta('Campos incompletos', 'Completa nombres, apellidos, cedula, correo y fecha de nacimiento. La cedula sera tu clave de acceso.');
      return;
    }

    const loading = await this.loadingController.create({
      message: 'Registrando cuenta...'
    });
    await loading.present();

    try {
      const usuarios = await this.usuariosService.getUsuarios();
      const existeCorreo = usuarios.some(usuario =>
        (usuario.correo ?? '').trim().toLowerCase() === correoNormalizado
      );
      const existeCedula = usuarios.some(usuario =>
        (usuario.cedula ?? '').trim().toLowerCase() === cedula.toLowerCase()
      );

      if (existeCorreo) {
        alertaPendiente = {
          header: 'Correo duplicado',
          message: 'Ya existe una cuenta registrada con ese correo.'
        };
        return;
      }

      if (existeCedula) {
        alertaPendiente = {
          header: 'Cedula duplicada',
          message: 'Ya existe una cuenta registrada con esa cedula.'
        };
        return;
      }

      await this.usuariosService.createUsuario({
        usuarioNombre: `${nombres} ${apellidos}`.trim(),
        nombres,
        apellidos,
        cedula,
        telefono: telefono || null,
        correo: correoNormalizado,
        clave,
        rol: 'estudiante',
        estado: 'activo',
        edad,
        fechaNacimiento: new Date(this.fechaNacimiento).toISOString(),
        seccion: seccion || null,
        creadoEn: new Date().toISOString()
      });

      await this.authService.login(correoNormalizado, clave);
      alertaPendiente = {
        header: 'Registro exitoso',
        message: 'Tu cuenta de estudiante fue creada correctamente.'
      };
      redirigirADashboard = true;
    } catch (error) {
      console.error(error);
      alertaPendiente = {
        header: 'No se pudo registrar',
        message: 'Ocurrio un problema al crear la cuenta.'
      };
    } finally {
      await loading.dismiss();
    }

    if (alertaPendiente) {
      await this.mostrarAlerta(alertaPendiente.header, alertaPendiente.message);
    }

    if (redirigirADashboard) {
      await this.router.navigate(['/cliente/dashboard']);
    }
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
    const aunNoCumple =
      hoy.getMonth() < nacimiento.getMonth() ||
      (hoy.getMonth() === nacimiento.getMonth() && hoy.getDate() < nacimiento.getDate());

    if (aunNoCumple) {
      edad--;
    }

    return edad >= 0 ? edad : null;
  }

  private async mostrarAlerta(header: string, message: string) {
    const alert = await this.alertController.create({
      header,
      message,
      buttons: ['OK']
    });
    await alert.present();
    await alert.onDidDismiss();
  }
}
