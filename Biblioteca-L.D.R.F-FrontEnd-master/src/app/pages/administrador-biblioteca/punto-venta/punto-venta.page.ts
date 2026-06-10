import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ComicsService } from '../../../services/comics';
import { VentasService } from '../../../services/ventas';
import { AuthService } from '../../../services/auth';
import { UsuariosService } from '../../../services/usuarios';
import { IComic } from '../../../../models/comic.model';
import { IVenta } from '../../../../models/venta.model';
import { IUsuario } from '../../../../models/usuario.model';
import { FormsModule } from '@angular/forms';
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
  IonCardHeader,
  IonCardTitle,
  IonBadge,
  IonList,
  IonItem,
  IonLabel,
  IonInput,
  AlertController,
  LoadingController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { checkmarkCircleOutline, closeCircleOutline, downloadOutline, mailOutline, receiptOutline, searchOutline, logOutOutline } from 'ionicons/icons';

export interface IItemCarrito {
  comic: IComic;
  cantidad: number;
  subtotal: number;
}

@Component({
  selector: 'app-punto-venta',
  templateUrl: './punto-venta.page.html',
  styleUrls: ['./punto-venta.page.scss'],
  standalone: true,
  imports: [
    FormsModule,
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
    IonCardHeader,
    IonCardTitle,
    IonBadge,
    IonList,
    IonItem,
    IonLabel,
    IonInput
  ]
})
export class PuntoVentaPage {

  private comicsService = inject(ComicsService);
  private ventasService = inject(VentasService);
  private usuariosService = inject(UsuariosService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private alertController = inject(AlertController);
  private loadingController = inject(LoadingController);

  public recursosPrestamo: IComic[] = [];
  public librosDigitales: IComic[] = [];
  public busquedaRecurso = '';
  public correoSolicitante = '';
  public solicitante: IUsuario | null = null;
  public recursosSeleccionados: IComic[] = [];

  constructor() {
    addIcons({ checkmarkCircleOutline, closeCircleOutline, downloadOutline, mailOutline, receiptOutline, searchOutline, logOutOutline });
  }

  ionViewWillEnter() {
    this.cargarComics();
  }

  cargarComics() {
    this.comicsService.getComics()
      .then((comics: IComic[]) => {
        this.recursosPrestamo = comics.filter(c =>
          c.stock > 0 &&
          c.permitePrestamo !== false &&
          c.tipoObjeto !== 'libro_digital'
        );
        this.librosDigitales = comics.filter(c =>
          c.tipoObjeto === 'libro_digital' &&
          c.permiteDescarga !== false
        );
      })
      .catch(error => console.error(error));
  }

  get recursosFiltrados(): IComic[] {
    const termino = this.busquedaRecurso.trim().toLowerCase();
    if (!termino) {
      return this.recursosPrestamo;
    }

    return this.recursosPrestamo.filter(recurso =>
      [
        recurso.nombre,
        recurso.codigoInterno,
        recurso.autor,
        recurso.categoria,
        recurso.tipoObjeto
      ].some(valor => (valor ?? '').toLowerCase().includes(termino))
    );
  }

  get librosDigitalesFiltrados(): IComic[] {
    const termino = this.busquedaRecurso.trim().toLowerCase();
    if (!termino) {
      return this.librosDigitales;
    }

    return this.librosDigitales.filter(recurso =>
      [
        recurso.nombre,
        recurso.codigoInterno,
        recurso.autor,
        recurso.categoria,
        recurso.tipoObjeto
      ].some(valor => (valor ?? '').toLowerCase().includes(termino))
    );
  }

  async buscarSolicitante() {
    const correo = this.correoSolicitante.trim().toLowerCase();
    if (!correo) {
      await this.mostrarAlerta('Correo requerido', 'Digite el correo registrado del solicitante.');
      return;
    }

    const usuarios = await this.usuariosService.getUsuarios();
    const usuario = usuarios.find(item => (item.correo ?? '').trim().toLowerCase() === correo);

    if (!usuario) {
      this.solicitante = null;
      await this.mostrarAlerta('Usuario no encontrado', 'No existe un usuario registrado con ese correo.');
      return;
    }

    if ((usuario.estado ?? 'activo') !== 'activo') {
      this.solicitante = null;
      await this.mostrarAlerta('Usuario inactivo', 'Este usuario no esta activo para solicitar prestamos.');
      return;
    }

    this.solicitante = usuario;
  }

  seleccionarRecurso(comic: IComic) {
    const yaSeleccionado = this.recursosSeleccionados.some(item => item.id === comic.id);
    if (yaSeleccionado) {
      return;
    }

    this.recursosSeleccionados = [...this.recursosSeleccionados, comic];
  }

  quitarRecurso(comic: IComic) {
    this.recursosSeleccionados = this.recursosSeleccionados.filter(item => item.id !== comic.id);
  }

  recursoEstaSeleccionado(comic: IComic): boolean {
    return this.recursosSeleccionados.some(item => item.id === comic.id);
  }

  abrirLibroDigital(recurso: IComic) {
    if (!recurso.archivoUrl) {
      this.mostrarAlerta('Archivo no disponible', 'Este libro digital no tiene archivo cargado.');
      return;
    }

    window.open(recurso.archivoUrl, '_blank', 'noopener');
  }

  async registrarPrestamo() {
    if (!this.solicitante) {
      await this.mostrarAlerta('Solicitante requerido', 'Busca primero el correo registrado del solicitante.');
      return;
    }

    if (this.recursosSeleccionados.length === 0) {
      await this.mostrarAlerta('Recursos requeridos', 'Selecciona al menos un recurso disponible para prestar.');
      return;
    }

    const alert = await this.alertController.create({
      header: 'Confirmar solicitud',
      message: `Se registraran ${this.recursosSeleccionados.length} recurso(s) para ${this.nombreSolicitante(this.solicitante)}.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Confirmar',
          handler: () => this.procesarPrestamo()
        }
      ]
    });
    await alert.present();
  }

  async procesarPrestamo() {
    if (!this.solicitante || this.recursosSeleccionados.length === 0) return;

    const loading = await this.loadingController.create({
      message: 'Registrando solicitud...'
    });
    await loading.present();

    const recursos = [...this.recursosSeleccionados];

    try {
      const prestamosRegistrados: IVenta[] = [];

      for (const recurso of recursos) {
        const venta: IVenta = {
          id: 0,
          subtotal: 0,
          impuesto: 0,
          total: 0,
          moneda: 'CRC',
          usuarioId: this.solicitante.id,
          productoId: recurso.id,
          descuento: 0,
          estado: 'solicitado',
          fechaLimite: this.sumarDiasSinFinDeSemana(new Date(), 7),
          observaciones: `Apartado registrado desde punto de solicitud: ${recurso.nombre}`
        };

        prestamosRegistrados.push(await this.ventasService.createVenta(venta));
      }

      await this.descargarBaucherSolicitud(prestamosRegistrados, recursos, this.solicitante);
      this.recursosSeleccionados = [];
      const alert = await this.alertController.create({
        header: 'Solicitud registrada',
        message: 'Las solicitudes se registraron correctamente, el stock fue apartado y el baucher fue generado.',
        buttons: [
          {
            text: 'Preparar correo',
            handler: () => this.abrirCorreoVoucher(prestamosRegistrados, recursos, this.solicitante!)
          },
          { text: 'OK' }
        ]
      });
      await alert.present();
      this.cargarComics();
    } catch (error) {
      const alert = await this.alertController.create({
        header: 'Error',
        message: error instanceof Error ? error.message : 'No se pudo registrar la solicitud',
        buttons: ['OK']
      });
      await alert.present();
    } finally {
      await loading.dismiss();
    }
  }

  async descargarBaucherSolicitud(prestamos: IVenta[], recursos: IComic[], solicitante: IUsuario) {
    const { default: jsPDF } = await import('jspdf');
    const fechaPrestamo = prestamos[0]?.fecha ? new Date(prestamos[0].fecha) : new Date();
    const pdf = new jsPDF();

    pdf.setFillColor(25, 118, 210);
    pdf.rect(0, 0, 210, 24, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(17);
    pdf.text('Biblioteca L.D.R.F - Baucher de Solicitud', 105, 15, { align: 'center' });

    pdf.setTextColor(40, 40, 40);
    pdf.setFontSize(11);
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Prestamos: ${prestamos.map(item => `#${item.id}`).join(', ')}`, 14, 34);
    pdf.text(`Fecha de solicitud: ${fechaPrestamo.toLocaleString()}`, 14, 42);
    pdf.text(`Solicitante: ${this.nombreSolicitante(solicitante)}`, 14, 50);
    pdf.text(`Correo: ${solicitante.correo}`, 14, 58);

    pdf.setDrawColor(210, 210, 210);
    pdf.roundedRect(14, 68, 182, 14, 3, 3);
    pdf.setFont('helvetica', 'bold');
    pdf.text('Recursos solicitados', 18, 77);

    pdf.setFont('helvetica', 'normal');
    let y = 94;
    recursos.forEach((recurso, index) => {
      const prestamo = prestamos[index];
      const fechaLimite = prestamo?.fechaLimite ? new Date(prestamo.fechaLimite) : this.sumarDiasSinFinDeSemana(fechaPrestamo, 7);

      if (y > 250) {
        pdf.addPage();
        y = 24;
      }

      pdf.setFont('helvetica', 'bold');
      pdf.text(`${index + 1}. ${recurso.nombre}`, 18, y);
      pdf.setFont('helvetica', 'normal');
      pdf.text(`Prestamo #${prestamo?.id ?? 'N/A'} | Codigo: ${recurso.codigoInterno || 'N/A'} | Tipo: ${this.formatearTipoObjeto(recurso.tipoObjeto)}`, 18, y + 8);
      pdf.text(`Fecha limite: ${fechaLimite.toLocaleDateString()} | Ubicacion: ${recurso.ubicacion || 'N/A'}`, 18, y + 16);
      y += 28;
    });

    pdf.setFillColor(245, 247, 250);
    pdf.roundedRect(14, Math.min(y + 4, 252), 182, 28, 3, 3, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.text('Indicaciones', 18, Math.min(y + 14, 262));
    pdf.setFont('helvetica', 'normal');
    pdf.text('Presente este baucher en biblioteca y devuelva cada recurso antes de su fecha limite.', 18, Math.min(y + 23, 271), {
      maxWidth: 170
    });

    const blob = pdf.output('blob');
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `baucher-solicitud-${prestamos.map(item => item.id).join('-')}.pdf`;
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async descargarBaucherPrestamo(prestamo: IVenta, recurso: IComic, solicitante: IUsuario) {
    return this.descargarBaucherSolicitud([prestamo], [recurso], solicitante);
  }

  abrirCorreoVoucher(prestamos: IVenta[] | IVenta, recursos: IComic[] | IComic, solicitante: IUsuario) {
    const listaPrestamos = Array.isArray(prestamos) ? prestamos : [prestamos];
    const listaRecursos = Array.isArray(recursos) ? recursos : [recursos];
    const asunto = encodeURIComponent(`Baucher de solicitud ${listaPrestamos.map(item => `#${item.id}`).join(', ')}`);
    const cuerpo = encodeURIComponent(
      `Hola ${this.nombreSolicitante(solicitante)}.\n\n` +
      'Se registro la solicitud de estos recursos:\n' +
      listaRecursos.map((recurso, index) =>
        `- Prestamo #${listaPrestamos[index]?.id ?? 'N/A'}: ${recurso.nombre} (${recurso.codigoInterno || 'N/A'})`
      ).join('\n') +
      '\n\nAdjunte el PDF del baucher generado por el sistema antes de enviar este correo.'
    );
    window.location.href = `mailto:${solicitante.correo}?subject=${asunto}&body=${cuerpo}`;
  }

  async cerrarSesion() {
    await this.authService.logout();
    this.router.navigate(['/login']);
  }

  private nombreSolicitante(usuario: IUsuario): string {
    const nombre = `${usuario.nombres ?? ''} ${usuario.apellidos ?? ''}`.trim() || usuario.usuarioNombre;
    return nombre || usuario.correo;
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
    switch (tipo) {
      case 'libro_fisico': return 'Libro fisico';
      case 'equipo_institucion': return 'Equipo institucional';
      case 'libro_digital': return 'Libro digital';
      default: return tipo || 'Recurso';
    }
  }

  private async mostrarAlerta(header: string, message: string) {
    const alert = await this.alertController.create({
      header,
      message,
      buttons: ['OK']
    });
    await alert.present();
  }
}
