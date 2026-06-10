import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ProveedoresService } from '../../../services/proveedores';
import { SolicitudesProveedoresService } from '../../../services/solicitudes-proveedores';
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
import { addOutline, businessOutline, clipboardOutline, documentTextOutline, trashOutline } from 'ionicons/icons';

@Component({
  selector: 'app-solicitud-proveedores',
  templateUrl: './solicitud-proveedores.page.html',
  styleUrls: ['./solicitud-proveedores.page.scss'],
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
export class SolicitudProveedoresPage {
  private router = inject(Router);
  private proveedoresService = inject(ProveedoresService);
  private solicitudesService = inject(SolicitudesProveedoresService);
  private alertController = inject(AlertController);
  private loadingController = inject(LoadingController);

  public proveedores: IProveedor[] = [];
  public solicitudes: ISolicitudProveedor[] = [];

  constructor() {
    addIcons({ addOutline, businessOutline, clipboardOutline, documentTextOutline, trashOutline });
  }

  ionViewWillEnter() {
    this.cargarDatos();
  }

  async cargarDatos() {
    const loading = await this.loadingController.create({
      message: 'Cargando solicitudes...'
    });
    await loading.present();

    Promise.all([
      this.proveedoresService.getProveedores(),
      this.solicitudesService.getSolicitudes()
    ])
      .then(([proveedores, solicitudes]) => {
        this.proveedores = proveedores;
        this.solicitudes = solicitudes;
      })
      .catch(error => console.error(error))
      .finally(() => loading.dismiss());
  }

  nuevaSolicitud() {
    this.router.navigate(['/admin/solicitud-proveedores-form']);
  }

  irARecibirPedidos() {
    this.router.navigate(['/admin/recibir-pedidos']);
  }

  verProveedores() {
    this.router.navigate(['/admin/gestion-proveedores']);
  }

  nombreProveedor(idProveedor: number): string {
    return this.proveedores.find(item => item.id === idProveedor)?.nombre ?? 'Proveedor no encontrado';
  }

  async generarBaucher(solicitud: ISolicitudProveedor) {
    const { default: jsPDF } = await import('jspdf');
    const proveedor = this.nombreProveedor(solicitud.idProveedor);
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

  async eliminar(solicitud: ISolicitudProveedor) {
    const alert = await this.alertController.create({
      header: 'Confirmar',
      message: `¿Eliminar la solicitud de "${solicitud.comicSolicitado}"?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: () => {
            this.solicitudesService.deleteSolicitud(solicitud.id)
              .then(() => this.cargarDatos())
              .catch(error => console.error(error));
          }
        }
      ]
    });

    await alert.present();
  }
}
