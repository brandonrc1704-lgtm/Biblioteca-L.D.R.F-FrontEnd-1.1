import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { CarritoService, IItemCarrito } from '../../../services/carrito';
import { VentasService } from '../../../services/ventas';
import { AuthService } from '../../../services/auth';
import { ComicsService } from '../../../services/comics';
import { IVenta } from '../../../../models/venta.model';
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
  IonText,
  AlertController,
  LoadingController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { trashOutline, addOutline, removeOutline, cartOutline } from 'ionicons/icons';

@Component({
  selector: 'app-carrito',
  templateUrl: './carrito.page.html',
  styleUrls: ['./carrito.page.scss'],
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
    IonText
  ]
})
export class CarritoPage {

  private carritoService = inject(CarritoService);
  private ventasService = inject(VentasService);
  private authService = inject(AuthService);
  private comicsService = inject(ComicsService);
  private router = inject(Router);
  private alertController = inject(AlertController);
  private loadingController = inject(LoadingController);

  constructor() {
    addIcons({ trashOutline, addOutline, removeOutline, cartOutline });
  }

  get items(): IItemCarrito[] {
    return this.carritoService.getItems();
  }

  get subtotal(): number {
    return this.carritoService.getSubtotal();
  }

  get impuesto(): number {
    return this.carritoService.getImpuesto();
  }

  get total(): number {
    return this.carritoService.getTotal();
  }

  agregar(item: IItemCarrito) {
    this.carritoService.agregar(item.comic);
  }

  reducir(item: IItemCarrito) {
    this.carritoService.reducir(item.comic.id);
  }

  quitar(item: IItemCarrito) {
    this.carritoService.quitar(item.comic.id);
  }

  async comprar() {
    if (this.items.length === 0) {
      const alert = await this.alertController.create({
        header: 'Carrito vacío',
        message: 'Agregá al menos un comic al carrito',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    const alert = await this.alertController.create({
      header: 'Confirmar Compra',
      message: `Total a pagar: ₡${this.total.toFixed(2)}`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Confirmar',
          handler: () => this.procesarCompra()
        }
      ]
    });
    await alert.present();
  }

  async procesarCompra() {
    const loading = await this.loadingController.create({
      message: 'Procesando compra...'
    });
    await loading.present();

    const usuarioBackend = this.authService.getUsuarioBackend()
      ?? await this.authService.cargarUsuarioBackendActual();

    if (!usuarioBackend?.id) {
      loading.dismiss();
      const alert = await this.alertController.create({
        header: 'Usuario no válido',
        message: 'No se pudo identificar tu usuario para registrar la compra.',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    const itemsCompra = this.items.map(item => ({ ...item, comic: { ...item.comic } }));
    const correoCliente = this.authService.getUsuario()?.email ?? usuarioBackend.correo ?? 'cliente@tienda.com';

    const venta: IVenta = {
      id: 0,
      subtotal: parseFloat(this.subtotal.toFixed(2)),
      impuesto: parseFloat(this.impuesto.toFixed(2)),
      total: parseFloat(this.total.toFixed(2)),
      moneda: 'CRC',
      usuarioId: usuarioBackend.id,
      productoId: Number(itemsCompra[0]?.comic?.id) || 1,
      descuento: 0
    };

    this.ventasService.createVenta(venta)
      .then(async (ventaRegistrada) => {
        await Promise.all(
          itemsCompra.map(item => this.comicsService.reducirStock(item.comic.id, item.cantidad))
        );

        await this.descargarBaucherCompra(ventaRegistrada, itemsCompra, correoCliente);
        this.carritoService.limpiar();
        const alert = await this.alertController.create({
          header: '🎉 Compra Exitosa',
          message: 'Tu compra se realizó correctamente',
          buttons: [{
            text: 'OK',
            handler: () => this.router.navigate(['/cliente/mis-compras'])
          }]
        });
        await alert.present();
      })
      .catch(async (error) => {
        const alert = await this.alertController.create({
          header: 'Error',
          message: error instanceof Error ? error.message : 'No se pudo procesar la compra',
          buttons: ['OK']
        });
        await alert.present();
      })
      .finally(() => loading.dismiss());
  }

  async descargarBaucherCompra(venta: IVenta, items: IItemCarrito[], correoCliente: string) {
    const { default: jsPDF } = await import('jspdf');
    const fecha = venta.fecha ? new Date(venta.fecha).toLocaleString() : new Date().toLocaleString();
    const pdf = new jsPDF();

    pdf.setFillColor(25, 118, 210);
    pdf.rect(0, 0, 210, 24, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(18);
    pdf.text('Tienda Batarazo - Baucher de Compra', 105, 15, { align: 'center' });

    pdf.setTextColor(40, 40, 40);
    pdf.setFontSize(11);
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Compra #${venta.id}`, 14, 34);
    pdf.text(`Fecha: ${fecha}`, 14, 41);
    pdf.text(`Cliente: ${correoCliente}`, 14, 48);

    pdf.setDrawColor(210, 210, 210);
    pdf.roundedRect(14, 56, 182, 14, 3, 3);
    pdf.setFont('helvetica', 'bold');
    pdf.text('Detalle de la compra', 18, 65);

    let y = 80;
    items.forEach((item, index) => {
      if (y > 245) {
        pdf.addPage();
        y = 20;
      }

      pdf.setFont('helvetica', 'bold');
      pdf.text(`${index + 1}. ${item.comic.nombre}`, 18, y);
      y += 8;

      pdf.setFont('helvetica', 'normal');
      pdf.text(`Cantidad: ${item.cantidad}`, 22, y);
      y += 7;
      pdf.text(`Precio unitario: CRC ${item.comic.precioFinal.toFixed(2)}`, 22, y);
      y += 7;
      pdf.text(`Subtotal: CRC ${item.subtotal.toFixed(2)}`, 22, y);
      y += 10;
    });

    const altoCajaTotales = 30;
    if (y + altoCajaTotales > 270) {
      pdf.addPage();
      y = 20;
    }

    pdf.setFillColor(245, 247, 250);
    pdf.roundedRect(14, y, 182, altoCajaTotales, 3, 3, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.text(`Subtotal: CRC ${venta.subtotal.toFixed(2)}`, 18, y + 9);
    pdf.text(`IVA: CRC ${venta.impuesto.toFixed(2)}`, 18, y + 18);
    pdf.text(`Total pagado: CRC ${venta.total.toFixed(2)}`, 18, y + 27);

    pdf.setFontSize(9);
    pdf.setTextColor(120, 120, 120);
    pdf.text('Documento generado desde el modulo de compras del cliente', 105, 285, { align: 'center' });

    const blob = pdf.output('blob');
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `baucher-compra-${venta.id}.pdf`;
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}
