import { Component, inject } from '@angular/core';
import { NavController } from '@ionic/angular/standalone';
import { ComicsService } from '../../../services/comics';
import { AuthService } from '../../../services/auth';
import { SolicitudesProveedoresService } from '../../../services/solicitudes-proveedores';
import { IComic } from '../../../../models/comic.model';
import { ISolicitudProveedor } from '../../../../models/solicitud-proveedor.model';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonGrid,
  IonRow,
  IonCol,
  IonCard,
  IonCardContent,
  IonText,
  LoadingController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { bookOutline, logOutOutline, receiptOutline, sparklesOutline } from 'ionicons/icons';

@Component({
  selector: 'app-cliente-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss'],
  standalone: true,
  imports: [
    IonContent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonGrid,
    IonRow,
    IonCol,
    IonCard,
    IonCardContent,
    IonText
  ]
})
export class ClienteDashboardPage {
  private navCtrl = inject(NavController);
  private comicsService = inject(ComicsService);
  private authService = inject(AuthService);
  private solicitudesService = inject(SolicitudesProveedoresService);
  private loadingController = inject(LoadingController);

  public ultimosIngresados: IComic[] = [];
  public nuevoStock: IComic[] = [];

  constructor() {
    addIcons({ bookOutline, logOutOutline, receiptOutline, sparklesOutline });
  }

  ionViewWillEnter() {
    this.cargarDashboard();
  }

  async cargarDashboard() {
    const loading = await this.loadingController.create({
      message: 'Cargando catalogo...'
    });
    await loading.present();

    Promise.all([
      this.comicsService.getComics(),
      this.solicitudesService.getSolicitudes()
    ])
      .then(([comics, solicitudes]) => {
        const ordenados = [...comics].sort((a, b) =>
          new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime()
        );
        this.ultimosIngresados = ordenados.slice(0, 5);
        this.nuevoStock = this.ordenarPorUltimoStock(comics, solicitudes).slice(0, 8);
      })
      .catch(error => console.error(error))
      .finally(() => loading.dismiss());
  }

  private ordenarPorUltimoStock(comics: IComic[], solicitudes: ISolicitudProveedor[]): IComic[] {
    const ultimaRecepcionPorComic = new Map<number, number>();

    solicitudes
      .filter(solicitud => solicitud.estado === 'recibido' && solicitud.idComic)
      .forEach((solicitud) => {
        const timestamp = new Date(solicitud.receivedAt ?? solicitud.createdAt ?? 0).getTime();
        const comicId = Number(solicitud.idComic);
        const timestampActual = ultimaRecepcionPorComic.get(comicId) ?? 0;

        if (timestamp > timestampActual) {
          ultimaRecepcionPorComic.set(comicId, timestamp);
        }
      });

    return [...comics]
      .filter(comic => comic.stock > 0)
      .sort((a, b) => {
        const fechaStockA = ultimaRecepcionPorComic.get(a.id) ?? 0;
        const fechaStockB = ultimaRecepcionPorComic.get(b.id) ?? 0;

        if (fechaStockA !== fechaStockB) {
          return fechaStockB - fechaStockA;
        }

        return new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime();
      });
  }

  irACatalogo() {
    this.navCtrl.navigateForward(['/cliente/list-comics']);
  }

  misCompras() {
    this.navCtrl.navigateForward(['/cliente/mis-compras']);
  }

  verDetalle(comic: IComic) {
    this.navCtrl.navigateForward(`/cliente/detail-comics/${comic.id}`);
  }

  async cerrarSesion() {
    await this.authService.logout();
    this.navCtrl.navigateRoot(['/login']);
  }
}
