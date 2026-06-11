import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonItem,
  IonLabel,
  IonInput,
  IonButton,
  IonIcon,
  LoadingController,
  AlertController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { eyeOffOutline, eyeOutline } from 'ionicons/icons';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: true,
  imports: [
    IonContent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonItem,
    IonLabel,
    IonInput,
    IonButton,
    IonIcon,
    FormsModule
  ]
})
export class LoginPage {

  private authService = inject(AuthService);
  private router = inject(Router);
  private loadingController = inject(LoadingController);
  private alertController = inject(AlertController);

  public correo: string = '';
  public clave: string = '';
  public mostrarClave = false;

  constructor() {
    addIcons({ eyeOffOutline, eyeOutline });
  }

  alternarMostrarClave() {
    this.mostrarClave = !this.mostrarClave;
  }

  irARegistro() {
    this.router.navigate(['/registro-cliente']);
  }

  async login() {
  const loading = await this.loadingController.create({
    message: 'Iniciando sesión...'
  });
  await loading.present();

  this.authService.login(this.correo, this.clave)
    .then((resultado: any) => {
      const rol = resultado.rol;
      if (rol === 'administracion' || rol === 'admin') {
        this.router.navigate(['/admin/dashboard']);
      } else if (rol === 'maestro' || rol === 'vendedor') {
        this.router.navigate(['/biblioteca/punto-solicitud']);
      } else {
        this.router.navigate(['/cliente/dashboard']);
      }
    })
    .catch(async (error) => {
      const alert = await this.alertController.create({
        header: 'Error',
        message: error instanceof Error
          ? error.message
          : 'Correo o clave incorrectos. Si eres estudiante, la clave es tu cedula registrada.',
        buttons: ['OK']
      });
      await alert.present();
    })
    .finally(() => {
      loading.dismiss();
    });
}
}
