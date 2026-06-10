import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ComicsService } from '../../../services/comics';
import { ProveedoresService } from '../../../services/proveedores';
import { SolicitudesProveedoresService } from '../../../services/solicitudes-proveedores';
import { IComic } from '../../../../models/comic.model';
import { IProveedor } from '../../../../models/proveedor.model';
import { ISolicitudProveedor } from '../../../../models/solicitud-proveedor.model';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonBackButton,
  IonButton,
  IonIcon,
  IonList,
  IonItem,
  IonLabel,
  IonBadge,
  AlertController,
  LoadingController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { checkmarkCircleOutline, clipboardOutline, cubeOutline } from 'ionicons/icons';

@Component({
  selector: 'app-recibir-pedidos',
  templateUrl: './recibir-pedidos.page.html',
  styleUrls: ['./recibir-pedidos.page.scss'],
  standalone: true,
  imports: [
    IonContent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonButton,
    IonIcon,
    IonList,
    IonItem,
    IonLabel,
    IonBadge
  ]
})
export class RecibirPedidosPage {
  private router = inject(Router);
  private comicsService = inject(ComicsService);
  private proveedoresService = inject(ProveedoresService);
  private solicitudesService = inject(SolicitudesProveedoresService);
  private alertController = inject(AlertController);
  private loadingController = inject(LoadingController);

  public proveedores: IProveedor[] = [];
  public comics: IComic[] = [];
  public solicitudesPendientes: ISolicitudProveedor[] = [];
  public solicitudesRecibidas: ISolicitudProveedor[] = [];

  constructor() {
    addIcons({ checkmarkCircleOutline, clipboardOutline, cubeOutline });
  }

  ionViewWillEnter() {
    this.cargarDatos();
  }

  async cargarDatos() {
    const loading = await this.loadingController.create({
      message: 'Cargando pedidos...'
    });
    await loading.present();

    Promise.all([
      this.comicsService.getComics(),
      this.proveedoresService.getProveedores(),
      this.solicitudesService.getSolicitudes()
    ])
      .then(([comics, proveedores, solicitudes]) => {
        this.comics = comics.map(comic => ({
          ...comic,
          id: Number(comic.id) || 0,
          idProveedor: Number(comic.idProveedor) || 0,
          valorBase: Number(comic.valorBase) || 0,
          precioFinal: Number(comic.precioFinal) || 0,
          stock: Number(comic.stock) || 0
        }));
        this.proveedores = proveedores;
        const solicitudesNormalizadas = solicitudes.map(item => ({
          ...item,
          id: Number(item.id) || 0,
          idProveedor: Number(item.idProveedor) || 0,
          idComic: Number(item.idComic) || 0,
          cantidad: Number(item.cantidad) || 0
        }));
        this.solicitudesPendientes = solicitudesNormalizadas.filter(item => item.estado === 'pendiente');
        this.solicitudesRecibidas = solicitudesNormalizadas.filter(item => item.estado === 'recibido');
      })
      .catch(error => console.error(error))
      .finally(() => loading.dismiss());
  }

  volverASolicitudes() {
    this.router.navigate(['/admin/solicitud-proveedores']);
  }

  nombreProveedor(idProveedor: number): string {
    return this.proveedores.find(item => item.id === idProveedor)?.nombre ?? 'Proveedor no encontrado';
  }

  async recibirPedido(solicitud: ISolicitudProveedor) {
    const alert = await this.alertController.create({
      header: 'Confirmar llegada',
      message: `¿Marcar como recibido "${solicitud.comicSolicitado}" y sumar ${solicitud.cantidad} unidades al stock?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Recibir',
          handler: async () => {
            const loading = await this.loadingController.create({
              message: 'Recibiendo pedido...'
            });
            await loading.present();

            try {
              const comic = this.resolverComicSolicitud(solicitud);
              if (!comic) {
                throw new Error(`No se encontro un comic registrado para "${solicitud.comicSolicitado}"`);
              }

              const cantidad = Number(solicitud.cantidad) || 0;
              if (cantidad <= 0) {
                throw new Error('La cantidad del pedido no es valida');
              }

              await this.comicsService.updateComic(comic.id, {
                ...comic,
                stock: (Number(comic.stock) || 0) + cantidad
              });

              await this.solicitudesService.updateSolicitud(solicitud.id, {
                ...solicitud,
                idComic: comic.id,
                estado: 'recibido',
                receivedAt: new Date()
              });

              await this.cargarDatos();
            } catch (error) {
              console.error(error);
              const errorAlert = await this.alertController.create({
                header: 'No se pudo recibir',
                message: error instanceof Error
                  ? error.message
                  : `No se pudo actualizar el stock del comic "${solicitud.comicSolicitado}"`,
                buttons: ['OK']
              });
              await errorAlert.present();
            } finally {
              loading.dismiss();
            }
          }
        }
      ]
    });

    await alert.present();
  }

  private resolverComicSolicitud(solicitud: ISolicitudProveedor): IComic | undefined {
    const solicitudComicId = Number(solicitud.idComic) || 0;
    const solicitudProveedorId = Number(solicitud.idProveedor) || 0;
    const nombreNormalizado = this.normalizarTexto(solicitud.comicSolicitado);

    if (solicitudComicId) {
      const comicPorId = this.comics.find(comic => Number(comic.id) === solicitudComicId);
      if (comicPorId) {
        return comicPorId;
      }
    }

    const comicsMismoNombre = this.comics.filter(
      comic => this.normalizarTexto(comic.nombre) === nombreNormalizado
    );

    if (comicsMismoNombre.length === 1) {
      return comicsMismoNombre[0];
    }

    const comicPorProveedor = comicsMismoNombre.find(
      comic => Number(comic.idProveedor) === solicitudProveedorId
    );

    if (comicPorProveedor) {
      return comicPorProveedor;
    }

    const comicsProveedor = this.comics.filter(
      comic => Number(comic.idProveedor) === solicitudProveedorId
    );

    if (comicsProveedor.length === 1) {
      return comicsProveedor[0];
    }

    const mejorCoincidenciaProveedor = this.buscarMejorCoincidencia(nombreNormalizado, comicsProveedor);
    if (mejorCoincidenciaProveedor) {
      return mejorCoincidenciaProveedor;
    }

    const mejorCoincidenciaGlobal = this.buscarMejorCoincidencia(nombreNormalizado, this.comics, 0.72);
    if (mejorCoincidenciaGlobal) {
      return mejorCoincidenciaGlobal;
    }

    return undefined;
  }

  private normalizarTexto(valor: string | undefined): string {
    return (valor ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  private buscarMejorCoincidencia(
    nombreSolicitud: string,
    comics: IComic[],
    umbralMinimo = 0.6
  ): IComic | undefined {
    if (!nombreSolicitud || comics.length === 0) {
      return undefined;
    }

    let mejorComic: IComic | undefined;
    let mejorPuntaje = 0;

    for (const comic of comics) {
      const nombreComic = this.normalizarTexto(comic.nombre);
      const puntaje = this.calcularSimilitud(nombreSolicitud, nombreComic);

      if (puntaje > mejorPuntaje) {
        mejorPuntaje = puntaje;
        mejorComic = comic;
      }
    }

    return mejorPuntaje >= umbralMinimo ? mejorComic : undefined;
  }

  private calcularSimilitud(textoA: string, textoB: string): number {
    if (textoA === textoB) {
      return 1;
    }

    if (!textoA || !textoB) {
      return 0;
    }

    if (textoA.includes(textoB) || textoB.includes(textoA)) {
      return 0.9;
    }

    const distancia = this.calcularDistanciaLevenshtein(textoA, textoB);
    const longitudMaxima = Math.max(textoA.length, textoB.length);
    return longitudMaxima === 0 ? 1 : 1 - distancia / longitudMaxima;
  }

  private calcularDistanciaLevenshtein(textoA: string, textoB: string): number {
    const filas = textoA.length + 1;
    const columnas = textoB.length + 1;
    const matriz = Array.from({ length: filas }, () => Array<number>(columnas).fill(0));

    for (let i = 0; i < filas; i++) {
      matriz[i][0] = i;
    }

    for (let j = 0; j < columnas; j++) {
      matriz[0][j] = j;
    }

    for (let i = 1; i < filas; i++) {
      for (let j = 1; j < columnas; j++) {
        const costo = textoA[i - 1] === textoB[j - 1] ? 0 : 1;

        matriz[i][j] = Math.min(
          matriz[i - 1][j] + 1,
          matriz[i][j - 1] + 1,
          matriz[i - 1][j - 1] + costo
        );
      }
    }

    return matriz[filas - 1][columnas - 1];
  }
}
