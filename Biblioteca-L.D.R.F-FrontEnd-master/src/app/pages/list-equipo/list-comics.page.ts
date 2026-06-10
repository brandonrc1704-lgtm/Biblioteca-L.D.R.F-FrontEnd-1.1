import { Component, inject } from '@angular/core';
import { NavController } from '@ionic/angular/standalone';
import { ComicsService } from '../../services/comics';
import { SolicitudesProveedoresService } from '../../services/solicitudes-proveedores';
import { IComic } from '../../../models/comic.model';
import { ISolicitudProveedor } from '../../../models/solicitud-proveedor.model';
import { AuthService } from '../../services/auth';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonSearchbar,
  LoadingController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { logOutOutline, businessOutline, receiptOutline } from 'ionicons/icons';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-list-comics',
  templateUrl: './list-comics.page.html',
  styleUrls: ['./list-comics.page.scss'],
  standalone: true,
  imports: [
    IonContent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonSearchbar,
    FormsModule
  ]
})
export class ListComicsPage {

  private comicsService: ComicsService = inject(ComicsService);
  private solicitudesService = inject(SolicitudesProveedoresService);
  private loadingController: LoadingController = inject(LoadingController);
  private authService = inject(AuthService);
  private navCtrl = inject(NavController);

  public comics: IComic[] = [];
  public comicsFiltrados: IComic[] = [];
  public ultimosIngresados: IComic[] = [];
  public recienLlegados: IComic[] = [];
  public busqueda: string = '';

  constructor() {
    addIcons({ businessOutline, logOutOutline, receiptOutline });
  }

  ionViewWillEnter() {
    this.loadComics();
  }

  async loadComics() {
    let loading: any;
    loading = await this.loadingController.create({
      message: 'Cargando comics...'
    });
    loading.present();

    Promise.all([
      this.comicsService.getComics(),
      this.solicitudesService.getSolicitudes()
    ]).then(([comics, solicitudes]: [IComic[], ISolicitudProveedor[]]) => {
      const ordenados = [...comics].sort((a, b) =>
        new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime()
      );
      this.comics = ordenados;
      this.comicsFiltrados = ordenados;
      this.ultimosIngresados = ordenados.slice(0, 5);
      this.recienLlegados = this.ordenarPorUltimoStock(ordenados, solicitudes).slice(0, 10);
    }).catch(error => {
      console.error(error);
    }).finally(() => {
      loading?.dismiss();
    });
  }

  buscar(event: any){
    const termino = (event.detail.value || '').toLowerCase();
    this.comicsFiltrados = this.comics.filter(c =>
      c.nombre.toLowerCase().includes(termino) ||
      c.edicion?.toLowerCase().includes(termino)
    );

    this.recienLlegados = this.comicsFiltrados
      .filter(comic => comic.stock > 0)
      .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())
      .slice(0, 10);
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

  goToDetail(comic: IComic) {
    this.navCtrl.navigateForward(`/cliente/detail-comics/${comic.id}`);
  }

  misCompras() {
    this.navCtrl.navigateForward(['/cliente/mis-compras']);
  }

  irDashboard() {
    this.navCtrl.navigateBack(['/cliente/dashboard']);
  }

  async cerrarSesion() {
    await this.authService.logout();
    this.navCtrl.navigateForward(['/login']);
  }
}
