import { Component, inject } from '@angular/core';
import {
  IonBadge,
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonTitle,
  IonToolbar,
  LoadingController
} from '@ionic/angular/standalone';
import { VentasService } from '../../../services/ventas';
import { ComicsService } from '../../../services/comics';
import { AuthService } from '../../../services/auth';
import { IVenta } from '../../../../models/venta.model';
import { IComic } from '../../../../models/comic.model';

interface IPrestamoVista extends IVenta {
  recurso?: IComic;
}

@Component({
  selector: 'app-mis-compras',
  templateUrl: './mis-compras.page.html',
  styleUrls: ['./mis-compras.page.scss'],
  standalone: true,
  imports: [
    IonBadge,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonTitle,
    IonToolbar
  ]
})
export class MisComprasPage {
  private prestamosService = inject(VentasService);
  private comicsService = inject(ComicsService);
  private authService = inject(AuthService);
  private loadingController = inject(LoadingController);

  public prestamos: IPrestamoVista[] = [];
  public cargando = false;
  public usuarioIdActual = 0;

  ionViewWillEnter() {
    this.cargarPrestamos();
  }

  async cargarPrestamos() {
    const loading = await this.loadingController.create({
      message: 'Cargando prestamos...'
    });

    this.cargando = true;
    await loading.present();

    try {
      const usuarioBackend = this.authService.getUsuarioBackend()
        ?? await this.authService.cargarUsuarioBackendActual();
      this.usuarioIdActual = Number(usuarioBackend?.id) || 0;

      const [prestamos, recursos] = await Promise.all([
        this.prestamosService.getVentas(),
        this.comicsService.getComics()
      ]);

      const recursoPorId = new Map<number, IComic>(
        recursos.map(recurso => [Number(recurso.id), recurso])
      );

      const prestamosFiltrados = this.usuarioIdActual
        ? prestamos.filter(prestamo => Number(prestamo.usuarioId) === this.usuarioIdActual)
        : prestamos;

      this.prestamos = prestamosFiltrados
        .map(prestamo => ({
          ...prestamo,
          recurso: recursoPorId.get(Number(prestamo.productoId))
        }))
        .sort((a, b) => this.obtenerTiempo(b.fecha) - this.obtenerTiempo(a.fecha));
    } catch (error) {
      console.error('No se pudieron cargar prestamos:', error);
      this.prestamos = [];
    } finally {
      this.cargando = false;
      await loading.dismiss();
    }
  }

  colorEstado(estado?: string): string {
    switch ((estado ?? '').toLowerCase()) {
      case 'activo':
        return 'success';
      case 'devuelto':
      case 'finalizado':
        return 'medium';
      case 'vencido':
      case 'atrasado':
        return 'danger';
      default:
        return 'primary';
    }
  }

  formatearFecha(fecha?: Date | string | null): string {
    if (!fecha) {
      return 'Sin fecha';
    }

    const fechaObj = new Date(fecha);
    return Number.isNaN(fechaObj.getTime()) ? 'Sin fecha' : fechaObj.toLocaleDateString();
  }

  private obtenerTiempo(fecha?: Date | string): number {
    if (!fecha) {
      return 0;
    }

    const fechaObj = new Date(fecha);
    return Number.isNaN(fechaObj.getTime()) ? 0 : fechaObj.getTime();
  }
}
