import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IComic } from '../../../models/comic.model';
import { ComicsService } from '../../services/comics';
import { VentasService } from '../../services/ventas';
import { DescargasService } from '../../services/descargas';
import { AuthService } from '../../services/auth';
import { UsuariosService } from '../../services/usuarios';
import { IVenta } from '../../../models/venta.model';
import { IDescarga } from '../../../models/descarga.model';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonBackButton,
  IonButton,
  IonIcon,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardSubtitle,
  IonCardContent,
  IonImg,
  IonText,
  IonBadge,
  ToastController,
  AlertController,
  LoadingController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { downloadOutline, documentTextOutline } from 'ionicons/icons';

@Component({
  selector: 'app-detail-comics',
  templateUrl: './detail-comics.page.html',
  styleUrls: ['./detail-comics.page.scss'],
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
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonImg,
    IonText,
    IonBadge
  ]
})
export class DetailComicsPage implements OnInit {

  private route = inject(ActivatedRoute);
  private comicsService = inject(ComicsService);
  private ventasService = inject(VentasService);
  private descargasService = inject(DescargasService);
  private authService = inject(AuthService);
  private usuariosService = inject(UsuariosService);
  private router = inject(Router);
  private toastController = inject(ToastController);
  private alertController = inject(AlertController);
  private loadingController = inject(LoadingController);

  public comic: IComic | null = null;

  constructor() {
    addIcons({ downloadOutline, documentTextOutline });
  }

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadComic(+id); 
    }
  }

  loadComic(id: number) { 
    this.comicsService.getComic(id).then((comic: IComic) => { 
        this.comic = comic;
      })
      .catch(err => {
        console.error('Error cargando comic:', err);
      });
  }

  get esLibroDigital(): boolean {
    return this.comic?.tipoObjeto === 'libro_digital';
  }

  get accionPrincipalTexto(): string {
    if (!this.comic) return 'Cargando';
    if (this.esLibroDigital) return 'Descargar libro digital';
    return this.comic.stock === 0 ? 'Sin stock' : 'Solicitar prestamo';
  }

  get accionPrincipalIcono(): string {
    return this.esLibroDigital ? 'download-outline' : 'document-text-outline';
  }

  get accionPrincipalDeshabilitada(): boolean {
    if (!this.comic) return true;
    if (this.esLibroDigital) return !this.comic.permiteDescarga || !this.comic.archivoUrl;
    return this.comic.stock === 0 || this.comic.permitePrestamo === false;
  }

  async ejecutarAccionPrincipal() {
    if (!this.comic) return;

    if (this.esLibroDigital) {
      await this.descargarLibroDigital();
      return;
    }

    await this.solicitarPrestamo();
  }

  async solicitarPrestamo() {
    if (!this.comic) return;

    if (this.comic.stock === 0 || this.comic.permitePrestamo === false) {
      const alert = await this.alertController.create({
        header: 'No disponible',
        message: 'Este recurso no esta disponible para prestamo.',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    const confirmacion = await this.alertController.create({
      header: 'Confirmar prestamo',
      message: `Se registrara el prestamo de "${this.comic.nombre}" y se descargara el baucher.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Confirmar',
          handler: () => this.procesarPrestamo()
        }
      ]
    });
    await confirmacion.present();
  }

  async procesarPrestamo() {
    if (!this.comic) return;

    const loading = await this.loadingController.create({
      message: 'Registrando prestamo...'
    });
    await loading.present();

    try {
      const usuarioBackend = await this.authService.cargarUsuarioBackendActual()
        ?? this.authService.getUsuarioBackend();

      if (!usuarioBackend?.id) {
        throw new Error('No se pudo identificar tu usuario para registrar el prestamo.');
      }

      const comicPrestado = { ...this.comic };
      const correoCliente = this.authService.getUsuario()?.email ?? usuarioBackend.correo ?? 'cliente@biblioteca.local';
      const usuarioSolicitante = await this.usuariosService.getUsuario(usuarioBackend.id)
        .catch(() => usuarioBackend);
      const nombreSolicitante = this.obtenerNombreSolicitante(usuarioSolicitante, correoCliente);
      const fechaLimite = this.sumarDiasSinFinDeSemana(new Date(), 7);
      const prestamo: IVenta = {
        id: 0,
        subtotal: 0,
        impuesto: 0,
        total: 0,
        moneda: 'CRC',
        usuarioId: usuarioBackend.id,
        productoId: comicPrestado.id,
        descuento: 0,
        estado: 'activo',
        fechaLimite,
        observaciones: `Prestamo solicitado desde detalle del cliente: ${comicPrestado.nombre}`
      };

      const prestamoRegistrado = await this.ventasService.createVenta(prestamo);
      await this.descargarBaucherPrestamo(prestamoRegistrado, comicPrestado, correoCliente, nombreSolicitante);
      await this.loadComic(comicPrestado.id);

      const alert = await this.alertController.create({
        header: 'Prestamo registrado',
        message: 'Tu baucher de prestamo se descargo correctamente.',
        buttons: ['OK']
      });
      await alert.present();
    } catch (error) {
      const alert = await this.alertController.create({
        header: 'Error',
        message: error instanceof Error ? error.message : 'No se pudo registrar el prestamo.',
        buttons: ['OK']
      });
      await alert.present();
    } finally {
      await loading.dismiss();
    }
  }

  async descargarLibroDigital() {
    if (!this.comic) return;

    if (!this.comic.archivoUrl || this.comic.permiteDescarga === false) {
      const alert = await this.alertController.create({
        header: 'Descarga no disponible',
        message: 'Este libro digital no tiene un archivo disponible para descargar.',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    const loading = await this.loadingController.create({
      message: 'Preparando descarga...'
    });
    await loading.present();

    try {
      const usuarioBackend = this.authService.getUsuarioBackend()
        ?? await this.authService.cargarUsuarioBackendActual();

      if (!usuarioBackend?.id) {
        throw new Error('No se pudo identificar tu usuario para registrar la descarga.');
      }

      const descarga: IDescarga = {
        idDescarga: 0,
        idUsuario: usuarioBackend.id,
        idProducto: this.comic.id,
        fechaDescarga: new Date(),
        dispositivo: navigator.userAgent,
        observaciones: `Descarga digital: ${this.comic.nombre}`
      };

      await this.descargasService.createDescarga(descarga)
        .catch(error => console.warn('No se pudo registrar la descarga en la API:', error));

      this.descargarArchivo(this.comic.archivoUrl, this.obtenerNombreArchivo(this.comic));

      const toast = await this.toastController.create({
        message: 'Descarga iniciada',
        duration: 2000,
        position: 'bottom',
        color: 'success'
      });
      await toast.present();
    } catch (error) {
      const alert = await this.alertController.create({
        header: 'Error',
        message: error instanceof Error ? error.message : 'No se pudo descargar el libro digital.',
        buttons: ['OK']
      });
      await alert.present();
    } finally {
      await loading.dismiss();
    }
  }

  async descargarBaucherPrestamo(prestamo: IVenta, comic: IComic, correoCliente: string, nombreSolicitante: string) {
    const { default: jsPDF } = await import('jspdf');
    const fechaPrestamo = prestamo.fecha ? new Date(prestamo.fecha) : new Date();
    const fechaLimite = prestamo.fechaLimite ? new Date(prestamo.fechaLimite) : this.sumarDiasSinFinDeSemana(fechaPrestamo, 7);
    const pdf = new jsPDF();

    pdf.setFillColor(25, 118, 210);
    pdf.rect(0, 0, 210, 24, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(17);
    pdf.text('Biblioteca L.D.R.F - Baucher de Prestamo', 105, 15, { align: 'center' });

    pdf.setTextColor(40, 40, 40);
    pdf.setFontSize(11);
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Prestamo #${prestamo.id}`, 14, 34);
    pdf.text(`Fecha de prestamo: ${fechaPrestamo.toLocaleString()}`, 14, 42);
    pdf.text(`Fecha limite: ${this.formatearFechaLimiteVoucher(fechaLimite, comic)}`, 14, 50);
    pdf.text(`Solicitante: ${nombreSolicitante}`, 14, 58);
    pdf.text(`Correo: ${correoCliente}`, 14, 66);

    pdf.setDrawColor(210, 210, 210);
    pdf.roundedRect(14, 76, 182, 14, 3, 3);
    pdf.setFont('helvetica', 'bold');
    pdf.text('Detalle del recurso prestado', 18, 85);

    pdf.setFont('helvetica', 'normal');
    pdf.text(`Titulo: ${comic.nombre}`, 18, 102);
    pdf.text(`Codigo interno: ${comic.codigoInterno || 'N/A'}`, 18, 110);
    pdf.text(`Tipo: ${this.formatearTipoObjeto(comic.tipoObjeto)}`, 18, 118);
    pdf.text(`Autor: ${comic.autor || 'N/A'}`, 18, 126);
    pdf.text(`Categoria: ${comic.categoria || 'N/A'}`, 18, 134);
    pdf.text(`Ubicacion: ${comic.ubicacion || 'N/A'}`, 18, 142);
    pdf.text('Cantidad: 1', 18, 150);
    pdf.text(`Estado: ${prestamo.estado || 'activo'}`, 18, 158);

    pdf.setFillColor(245, 247, 250);
    pdf.roundedRect(14, 172, 182, 34, 3, 3, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.text('Indicaciones', 18, 183);
    pdf.setFont('helvetica', 'normal');
    pdf.text('Presente este baucher en biblioteca y devuelva el recurso antes de la fecha limite.', 18, 193, {
      maxWidth: 170
    });

    pdf.setFontSize(9);
    pdf.setTextColor(120, 120, 120);
    pdf.text('Documento generado desde el modulo cliente de la biblioteca', 105, 285, { align: 'center' });

    const blob = pdf.output('blob');
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `baucher-prestamo-${prestamo.id}.pdf`;
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  volverAlCatalogo() {
    this.router.navigate(['/cliente/list-comics']);
  }

  private descargarArchivo(url: string, nombreArchivo: string): void {
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombreArchivo;
    enlace.target = '_blank';
    enlace.rel = 'noopener';
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
  }

  private obtenerNombreArchivo(comic: IComic): string {
    const extension = comic.tipoArchivo || this.obtenerExtensionDesdeUrl(comic.archivoUrl) || 'pdf';
    const nombreSeguro = comic.nombre
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'libro-digital';

    return `${nombreSeguro}.${extension.replace('.', '')}`;
  }

  private obtenerExtensionDesdeUrl(url?: string): string {
    const coincidencia = (url ?? '').split('?')[0].match(/\.([a-z0-9]+)$/i);
    return coincidencia?.[1] ?? '';
  }

  private obtenerNombreSolicitante(usuario: any, correo: string): string {
    const nombreCompleto = `${usuario?.nombres ?? ''} ${usuario?.apellidos ?? ''}`.trim();
    return nombreCompleto || usuario?.usuarioNombre || correo;
  }

  private formatearFechaLimiteVoucher(fecha: Date, comic: IComic): string {
    const fechaTexto = fecha.toLocaleDateString();
    return comic.tipoObjeto === 'equipo_institucion'
      ? `${fechaTexto}, antes de las 3:00 p. m.`
      : fechaTexto;
  }

  private sumarDiasSinFinDeSemana(fecha: Date, dias: number): Date {
    const resultado = new Date(fecha);
    resultado.setDate(resultado.getDate() + dias);

    if (resultado.getDay() === 6) {
      resultado.setDate(resultado.getDate() + 2);
    }

    if (resultado.getDay() === 0) {
      resultado.setDate(resultado.getDate() + 1);
    }

    return resultado;
  }

  private formatearTipoObjeto(tipo?: string): string {
    const etiquetas: Record<string, string> = {
      libro_fisico: 'Libro fisico',
      libro_digital: 'Libro digital',
      equipo_institucion: 'Equipo institucional'
    };

    return etiquetas[tipo ?? ''] ?? (tipo || 'N/A');
  }
}
