import { Component, Input, inject } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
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
  IonItem,
  IonLabel,
  IonInput,
  IonSelect,
  IonSelectOption,
  IonText,
  IonTextarea,
  LoadingController,
  AlertController
} from '@ionic/angular/standalone';

@Component({
  selector: 'app-solicitud-proveedores-form',
  templateUrl: './solicitud-proveedores-form.page.html',
  styleUrls: ['./solicitud-proveedores-form.page.scss'],
  standalone: true,
  imports: [
    IonContent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonButton,
    IonItem,
    IonLabel,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonText,
    IonTextarea,
    FormsModule
  ]
})
export class SolicitudProveedoresFormPage {
  @Input() id!: number;

  private router = inject(Router);
  private comicsService = inject(ComicsService);
  private proveedoresService = inject(ProveedoresService);
  private solicitudesService = inject(SolicitudesProveedoresService);
  private loadingController = inject(LoadingController);
  private alertController = inject(AlertController);

  public proveedores: IProveedor[] = [];
  public comics: IComic[] = [];
  public comicsFiltrados: IComic[] = [];
  public esEdicion = false;

  public solicitud: ISolicitudProveedor = {
    id: 0,
    idProveedor: 0,
    idComic: 0,
    comicSolicitado: '',
    cantidad: 1,
    valorBaseUnitario: 0,
    costoTotal: 0,
    notas: '',
    estado: 'pendiente',
    createdAt: new Date()
  };

  get comicSeleccionado(): IComic | undefined {
    return this.comics.find(comic => Number(comic.id) === Number(this.solicitud.idComic));
  }

  ionViewWillEnter() {
    this.cargarDatosBase();

    if (this.id) {
      this.esEdicion = true;
      this.cargarSolicitud();
    }
  }

  cargarDatosBase() {
    Promise.all([
      this.proveedoresService.getProveedores(),
      this.comicsService.getComics()
    ]).then(([proveedores, comics]) => {
      this.proveedores = proveedores.map(proveedor => ({
        ...proveedor,
        id: Number(proveedor.id) || 0
      }));
      this.comics = comics.map(comic => ({
        ...comic,
        id: Number(comic.id) || 0,
        idProveedor: Number(comic.idProveedor) || 0,
        valorBase: Number(comic.valorBase) || 0,
        precioFinal: Number(comic.precioFinal) || 0,
        stock: Number(comic.stock) || 0
      }));

      if (!this.esEdicion && proveedores.length > 0 && !this.solicitud.idProveedor) {
        this.solicitud.idProveedor = Number(proveedores[0].id) || 0;
      }

      this.actualizarComicsFiltrados();
    }).catch(error => console.error(error));
  }

  cargarSolicitud() {
    this.solicitudesService.getSolicitud(this.id).then((solicitud) => {
      if (solicitud) {
        this.solicitud = {
          ...solicitud,
          idProveedor: Number(solicitud.idProveedor) || 0,
          idComic: Number(solicitud.idComic) || 0,
          cantidad: Number(solicitud.cantidad) || 0,
          valorBaseUnitario: Number(solicitud.valorBaseUnitario) || 0,
          costoTotal: Number(solicitud.costoTotal) || 0
        };
        this.actualizarComicsFiltrados();
        this.recalcularCosto();
      }
    });
  }

  onProveedorChange(idProveedor: number | string | null | undefined) {
    this.solicitud.idProveedor = Number(idProveedor) || 0;
    this.actualizarComicsFiltrados();
  }

  onComicChange(idComic: number | string | null | undefined) {
    this.solicitud.idComic = Number(idComic) || 0;
    const comicSeleccionado = this.comics.find(comic => Number(comic.id) === this.solicitud.idComic);
    this.solicitud.comicSolicitado = comicSeleccionado?.nombre ?? '';
    this.solicitud.valorBaseUnitario = Number(comicSeleccionado?.valorBase) || 0;
    this.recalcularCosto();
  }

  onCantidadChange(cantidad: number | string | null | undefined) {
    this.solicitud.cantidad = Number(cantidad) || 0;
    this.recalcularCosto();
  }

  actualizarComicsFiltrados() {
    this.comicsFiltrados = this.comics.filter(
      comic => Number(comic.idProveedor) === Number(this.solicitud.idProveedor)
    );

    const comicSeleccionadoExiste = this.comicsFiltrados.some(
      comic => Number(comic.id) === Number(this.solicitud.idComic)
    );
    if (!comicSeleccionadoExiste) {
      this.onComicChange(this.comicsFiltrados[0]?.id ?? 0);
    }

    if (this.comicsFiltrados.length === 0) {
      this.solicitud.idComic = 0;
      this.solicitud.comicSolicitado = '';
      this.solicitud.valorBaseUnitario = 0;
      this.solicitud.costoTotal = 0;
    }
  }

  recalcularCosto() {
    const valorBase = Number(this.solicitud.valorBaseUnitario) || 0;
    const cantidad = Number(this.solicitud.cantidad) || 0;
    this.solicitud.costoTotal = Number((valorBase * cantidad).toFixed(2));
  }

  async guardar() {
    if (!this.solicitud.idProveedor || !this.solicitud.comicSolicitado || !this.solicitud.cantidad) {
      const alert = await this.alertController.create({
        header: 'Error',
        message: 'Proveedor, comic y cantidad son obligatorios',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    const loading = await this.loadingController.create({
      message: 'Guardando solicitud...'
    });
    await loading.present();

    const operacion = this.esEdicion
      ? this.solicitudesService.updateSolicitud(this.id, this.solicitud)
      : this.solicitudesService.createSolicitud(this.solicitud);

    Promise.resolve(operacion)
      .then(async (resultado) => {
        const solicitudGuardada = this.esEdicion
          ? { ...this.solicitud, id: this.id }
          : resultado as ISolicitudProveedor;

        await this.descargarBaucher(solicitudGuardada);
        setTimeout(() => {
          this.router.navigate(['/admin/solicitud-proveedores']);
        }, 400);
      })
      .catch(async () => {
        const alert = await this.alertController.create({
          header: 'Error',
          message: 'No se pudo guardar la solicitud',
          buttons: ['OK']
        });
        await alert.present();
      })
      .finally(() => loading.dismiss());
  }

  async descargarBaucher(solicitud: ISolicitudProveedor) {
    const { default: jsPDF } = await import('jspdf');
    const proveedor = this.proveedores.find(item => item.id === solicitud.idProveedor)?.nombre ?? 'Proveedor no encontrado';
    const fecha = solicitud.createdAt ? new Date(solicitud.createdAt).toLocaleString() : new Date().toLocaleString();
    const valorBase = solicitud.valorBaseUnitario ?? 0;
    const costoTotal = solicitud.costoTotal ?? valorBase * solicitud.cantidad;
    const pdf = new jsPDF();

    pdf.setFillColor(25, 118, 210);
    pdf.rect(0, 0, 210, 24, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(18);
    pdf.text('Tienda Batarazo - Baucher de Solicitud', 105, 15, { align: 'center' });

    pdf.setTextColor(40, 40, 40);
    pdf.setFontSize(11);
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Solicitud #${solicitud.id}`, 14, 34);
    pdf.text(`Fecha: ${fecha}`, 14, 41);
    pdf.text(`Proveedor: ${proveedor}`, 14, 48);

    pdf.setDrawColor(210, 210, 210);
    pdf.roundedRect(14, 56, 182, 58, 3, 3);

    pdf.setFont('helvetica', 'bold');
    pdf.text('Detalle del pedido', 18, 65);
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Comic solicitado: ${solicitud.comicSolicitado}`, 18, 75);
    pdf.text(`Cantidad: ${solicitud.cantidad}`, 18, 84);
    pdf.text(`Estado: ${solicitud.estado}`, 18, 93);
    pdf.text(`Valor base unitario: CRC ${valorBase.toFixed(2)}`, 18, 102);

    pdf.setFillColor(245, 247, 250);
    pdf.roundedRect(14, 122, 182, 22, 3, 3, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(14);
    pdf.text(`Costo total del pedido: CRC ${costoTotal.toFixed(2)}`, 18, 136);

    pdf.setFontSize(11);
    pdf.setFont('helvetica', 'bold');
    pdf.text('Notas', 14, 158);
    pdf.setFont('helvetica', 'normal');
    const notas = pdf.splitTextToSize(solicitud.notas || 'Sin notas adicionales', 178);
    pdf.text(notas, 14, 166);

    pdf.setFontSize(9);
    pdf.setTextColor(120, 120, 120);
    pdf.text('Documento generado desde el modulo Solicitud a Proveedores', 105, 285, { align: 'center' });

    const blob = pdf.output('blob');
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `baucher-solicitud-${solicitud.id}.pdf`;
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}
