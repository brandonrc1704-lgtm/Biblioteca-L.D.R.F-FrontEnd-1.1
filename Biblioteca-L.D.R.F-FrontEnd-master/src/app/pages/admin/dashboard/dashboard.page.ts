import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../services/auth';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonGrid,
  IonRow,
  IonCol,
  IonCard,
  IonCardTitle,
  IonCardContent,
  IonIcon,
  IonButton,
  IonButtons
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { bookOutline, peopleOutline, cartOutline, downloadOutline, calendarOutline, warningOutline, logOutOutline } from 'ionicons/icons';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss'],
  standalone: true,
  imports: [
    IonContent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonGrid,
    IonRow,
    IonCol,
    IonCard,
    IonCardTitle,
    IonCardContent,
    IonIcon,
    IonButton,
    IonButtons
  ]
})
export class DashboardPage {

  private router = inject(Router);
  private authService = inject(AuthService);
  public usuarioLabel = 'Administrador';
  public menuCards = [
    {
      title: 'Gestion de inventario',
      description: 'Actualiza catalogo, stock y detalles de cada recurso.',
      route: '/admin/gestion-comics',
      icon: 'book-outline',
      accent: '#7dd3fc'
    },
    {
      title: 'Gestion de usuarios',
      description: 'Consulta accesos, roles y datos del personal o estudiantes.',
      route: '/admin/gestion-usuarios',
      icon: 'people-outline',
      accent: '#93c5fd'
    },
    {
      title: 'Prestamos',
      description: 'Supervisa prestamos activos, devueltos, atrasados o perdidos.',
      route: '/admin/gestion-ventas',
      icon: 'cart-outline',
      accent: '#67e8f9'
    },
    {
      title: 'Descargas',
      description: 'Consulta descargas digitales por usuario y recurso.',
      route: '/admin/descargas',
      icon: 'download-outline',
      accent: '#a5f3fc'
    },
    {
      title: 'Sanciones',
      description: 'Registra y revisa sanciones activas, cumplidas o anuladas.',
      route: '/admin/sanciones',
      icon: 'warning-outline',
      accent: '#bae6fd'
    },
    {
      title: 'Horarios',
      description: 'Administra horarios por seccion, dia, materia y aula.',
      route: '/admin/horarios',
      icon: 'calendar-outline',
      accent: '#c4b5fd'
    }
  ];

  constructor() {
    addIcons({ bookOutline, peopleOutline, cartOutline, downloadOutline, calendarOutline, warningOutline, logOutOutline });
    this.usuarioLabel = this.authService.getUsuario()?.email ?? 'Administrador';
  }

  irA(ruta: string) {
    this.router.navigate([ruta]);
  }

  async cerrarSesion() {
    await this.authService.logout();
    this.router.navigate(['/login']);
  }
}
