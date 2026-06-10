import { Component, inject } from '@angular/core';
import { VentasService } from '../../../services/ventas';
import { UsuariosService } from '../../../services/usuarios';
import { ComicsService } from '../../../services/comics';
import { IVenta } from '../../../../models/venta.model';
import { IUsuario } from '../../../../models/usuario.model';
import { IComic } from '../../../../models/comic.model';
import { Router } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonBackButton,
  IonList,
  IonItem,
  IonLabel,
  IonBadge,
  IonButton,
  IonIcon,
  AlertController,
  LoadingController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { checkmarkDoneOutline, receiptOutline, shieldCheckmarkOutline, trashOutline } from 'ionicons/icons';

interface IPrestamoAdminVista extends IVenta {
  usuario?: IUsuario;
  recurso?: IComic;
}

@Component({
  selector: 'app-gestion-ventas',
  templateUrl: './gestion-ventas.page.html',
  styleUrls: ['./gestion-ventas.page.scss'],
  standalone: true,
  imports: [
    IonContent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonList,
    IonItem,
    IonLabel,
    IonBadge,
    IonButton,
    IonIcon
  ]
})
export class GestionVentasPage {

  private ventasService = inject(VentasService);
  private usuariosService = inject(UsuariosService);
  private comicsService = inject(ComicsService);
  private alertController = inject(AlertController);
  private loadingController = inject(LoadingController);
  private router = inject(Router);

  public ventas: IPrestamoAdminVista[] = [];
  public totalVentas: number = 0;

  constructor() {
    addIcons({ checkmarkDoneOutline, receiptOutline, shieldCheckmarkOutline, trashOutline });
  }

  ionViewWillEnter() {
    this.cargarVentas();
  }

  async cargarVentas() {
    const loading = await this.loadingController.create({
      message: 'Cargando ventas...'
    });
    await loading.present();

    Promise.all([
      this.ventasService.getVentas(),
      this.usuariosService.getUsuarios(),
      this.comicsService.getComics()
    ])
      .then(([ventas, usuarios, recursos]) => {
        const usuarioPorId = new Map<number, IUsuario>(
          usuarios.map(usuario => [Number(usuario.id), usuario])
        );
        const recursoPorId = new Map<number, IComic>(
          recursos.map(recurso => [Number(recurso.id), recurso])
        );

        this.ventas = ventas.map(venta => ({
          ...venta,
          usuario: usuarioPorId.get(Number(venta.usuarioId)),
          recurso: recursoPorId.get(Number(venta.productoId))
        }));
        this.totalVentas = ventas.reduce((acc, v) => acc + v.total, 0);
      })
      .catch(error => console.error(error))
      .finally(() => loading.dismiss());
  }

  nombreSolicitante(venta: IPrestamoAdminVista): string {
    const usuario = venta.usuario;
    if (!usuario) {
      return `Usuario #${venta.usuarioId}`;
    }

    const nombre = `${usuario.nombres ?? ''} ${usuario.apellidos ?? ''}`.trim();
    return nombre
      ? `${nombre} (${usuario.correo})`
      : usuario.correo || `Usuario #${venta.usuarioId}`;
  }

  nombreRecurso(venta: IPrestamoAdminVista): string {
    const recurso = venta.recurso;
    if (!recurso) {
      return `Producto #${venta.productoId || 'N/A'}`;
    }

    return recurso.codigoInterno
      ? `${recurso.nombre} (${recurso.codigoInterno})`
      : recurso.nombre;
  }

  puedeMarcarRecibido(venta: IPrestamoAdminVista): boolean {
    return !venta.fechaDevolucion &&
      !['devuelto', 'finalizado'].includes((venta.estado ?? '').toLowerCase());
  }

  async marcarRecibido(venta: IPrestamoAdminVista) {
    const alert = await this.alertController.create({
      header: 'Confirmar recibido',
      message: `¿Marcar como devuelto "${this.nombreRecurso(venta)}" y sumar 1 unidad al stock?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Recibido',
          handler: () => {
            const fechaDevolucion = this.fechaActualCostaRica();
            const observaciones = `${venta.observaciones ?? ''} Recurso recibido por biblioteca el ${fechaDevolucion}.`.trim();

            this.ventasService.updateVenta(venta.id, {
              ...venta,
              estado: 'devuelto',
              fechaDevolucion,
              observaciones
            })
              .then(() => this.cargarVentas())
              .catch(error => this.mostrarError(error));
          }
        }
      ]
    });
    await alert.present();
  }

  irASanciones(venta: IPrestamoAdminVista) {
    this.router.navigate(['/admin/sanciones'], {
      queryParams: {
        idUsuario: venta.usuarioId,
        idPrestamo: venta.id
      }
    });
  }

  async eliminar(venta: IVenta) {
    const alert = await this.alertController.create({
      header: 'Confirmar',
      message: `¿Eliminar venta #${venta.id}?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: () => {
            this.ventasService.deleteVenta(venta.id)
              .then(() => this.cargarVentas())
              .catch(error => console.error(error));
          }
        }
      ]
    });
    await alert.present();
  }

  private fechaActualCostaRica(): string {
    const partes = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Costa_Rica',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());
    const valor = (tipo: string) => partes.find(parte => parte.type === tipo)?.value ?? '';
    return `${valor('year')}-${valor('month')}-${valor('day')}`;
  }

  private async mostrarError(error: any) {
    const alert = await this.alertController.create({
      header: 'Error',
      message: error?.message ?? 'No se pudo actualizar el prestamo.',
      buttons: ['OK']
    });
    await alert.present();
  }
}
