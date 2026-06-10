import { Component, Input, OnDestroy, inject } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ComicsService } from '../../../services/comics';
import { PortadasStorageService } from '../../../services/portadas-storage';
import { IComic } from '../../../../models/comic.model';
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
  IonImg,
  LoadingController,
  AlertController
} from '@ionic/angular/standalone';

@Component({
  selector: 'app-gestion-comics-form',
  templateUrl: './gestion-comics-form.page.html',
  styleUrls: ['./gestion-comics-form.page.scss'],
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
    IonImg,
    FormsModule
  ]
})
export class GestionComicsFormPage implements OnDestroy {

  @Input() id!: number;

  private comicsService = inject(ComicsService);
  private portadasStorageService = inject(PortadasStorageService);
  private router = inject(Router);
  private loadingController = inject(LoadingController);
  private alertController = inject(AlertController);

  public esEdicion: boolean = false;
  public vistaPreviaPortada: string = '';
  public procesandoPortada: boolean = false;
  public procesandoArchivoDigital: boolean = false;
  public guardando: boolean = false;
  public estadoPortada: string = 'La imagen se optimiza automaticamente antes de subirse.';
  public estadoArchivoDigital: string = 'Selecciona el PDF que se descargara desde el detalle del cliente.';
  public progresoArchivoDigital: number | null = null;

  private portadaPendiente: File | null = null;
  private portadaPendienteDataUrl: string | null = null;
  private archivoDigitalPendiente: File | null = null;

  public comic: IComic = {
    id: 0,
    idProveedor: 0,
    nombre: '',
    codigoInterno: '',
    tipoObjeto: 'libro_fisico',
    descripcion: '',
    autor: '',
    editorial: '',
    numeroSaga: '',
    edicion: '',
    categoria: '',
    ubicacion: '',
    portada: '',
    archivoUrl: '',
    tipoArchivo: null,
    tamanoMb: null,
    version: 'libro_fisico',
    valorBase: 0,
    precioFinal: 0,
    stock: 0,
    permitePrestamo: true,
    permiteDescarga: false,
    estado: 'disponible',
    createdAt: new Date()
  };

  ionViewWillEnter() {
    if (this.id) {
      this.esEdicion = true;
      this.cargarComic();
    }
  }

  ngOnDestroy() {
    this.liberarVistaPrevia();
  }

  cargarComic() {
    this.comicsService.getComic(this.id).then((comic: IComic) => {
      this.comic = comic;
      this.aplicarReglasPorTipo(false);
      this.estadoArchivoDigital = this.comic.archivoUrl
        ? 'Archivo digital guardado. Puedes seleccionar otro PDF para reemplazarlo.'
        : 'Selecciona el PDF que se descargara desde el detalle del cliente.';
    });
  }

  get esLibroFisico(): boolean {
    return this.comic.tipoObjeto === 'libro_fisico';
  }

  get esLibroDigital(): boolean {
    return this.comic.tipoObjeto === 'libro_digital';
  }

  get esEquipoInstitucion(): boolean {
    return this.comic.tipoObjeto === 'equipo_institucion';
  }

  get mostrarCamposBibliograficos(): boolean {
    return this.esLibroFisico || this.esLibroDigital;
  }

  get mostrarCamposDigitales(): boolean {
    return this.esLibroDigital;
  }

  get mostrarStockFisico(): boolean {
    return this.esLibroFisico || this.esEquipoInstitucion;
  }

  onTipoObjetoChange(tipoObjeto: string) {
    this.comic.tipoObjeto = tipoObjeto;
    this.comic.version = tipoObjeto;
    this.aplicarReglasPorTipo();

    if (!this.esLibroDigital) {
      this.archivoDigitalPendiente = null;
      this.estadoArchivoDigital = 'Selecciona el PDF que se descargara desde el detalle del cliente.';
    }
  }

  async onPortadaSeleccionada(event: Event) {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];

    if (!archivo) {
      return;
    }

    this.procesandoPortada = true;
    this.estadoPortada = 'Optimizando portada...';

    try {
      const portadaOptimizada = await this.portadasStorageService.prepararPortada(archivo);
      this.portadaPendienteDataUrl = await this.portadasStorageService.convertirPortadaADataUrl(portadaOptimizada);
      this.portadaPendiente = portadaOptimizada;
      this.liberarVistaPrevia();
      this.vistaPreviaPortada = URL.createObjectURL(portadaOptimizada);
      this.estadoPortada = `Portada lista para subir (${this.formatearTamano(portadaOptimizada.size)}).`;
    } catch (error) {
      console.error('Error preparando portada:', error);
      this.portadaPendiente = null;
      this.portadaPendienteDataUrl = null;
      this.estadoPortada = 'No se pudo optimizar la portada seleccionada.';

      const alert = await this.alertController.create({
        header: 'Error',
        message: 'No se pudo procesar la imagen seleccionada. Intenta con otra portada.',
        buttons: ['OK']
      });
      await alert.present();
    } finally {
      this.procesandoPortada = false;
      input.value = '';
    }
  }

  get portadaPreview(): string {
    return this.vistaPreviaPortada || this.comic.portada || '';
  }

  async onArchivoDigitalSeleccionado(event: Event) {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];

    if (!archivo) {
      return;
    }

    if (archivo.type !== 'application/pdf' && !archivo.name.toLowerCase().endsWith('.pdf')) {
      input.value = '';
      const alert = await this.alertController.create({
        header: 'Archivo no valido',
        message: 'Selecciona un archivo PDF para el libro digital.',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    this.archivoDigitalPendiente = archivo;
    this.comic.tipoArchivo = 'pdf';
    this.comic.tamanoMb = Number((archivo.size / (1024 * 1024)).toFixed(2));
    this.progresoArchivoDigital = null;
    this.estadoArchivoDigital = `${archivo.name} listo para subir (${this.formatearTamano(archivo.size)}).`;
    input.value = '';
  }

  async guardar() {
    if (this.procesandoPortada || this.procesandoArchivoDigital || this.guardando) {
      return;
    }

    if (!this.comic.nombre || !this.comic.tipoObjeto) {
      const alert = await this.alertController.create({
        header: 'Error',
        message: 'El nombre y el tipo de objeto son obligatorios',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    this.aplicarReglasPorTipo();

    if (this.esLibroDigital && !this.comic.archivoUrl && !this.archivoDigitalPendiente) {
      const alert = await this.alertController.create({
        header: 'Archivo requerido',
        message: 'Selecciona el PDF del libro digital antes de guardar.',
        buttons: ['OK']
      });
      await alert.present();
      return;
    }

    const loading = await this.loadingController.create({
      message: this.portadaPendiente
        ? 'Subiendo portada...'
        : this.archivoDigitalPendiente
        ? 'Subiendo archivo digital...'
        : 'Guardando recurso...'
    });
    this.guardando = true;
    await loading.present();

    try {
      const comicBase: IComic = {
        ...this.comic,
        portada: this.comic.portadaRemota ?? this.comic.portada ?? ''
      };

      if (this.portadaPendiente) {
        this.estadoPortada = 'Subiendo portada al servidor local...';
        const portadaUrl = await this.portadasStorageService.subirPortada(this.portadaPendiente, true);
        comicBase.portada = portadaUrl;
        comicBase.portadaRemota = portadaUrl;
      }

      if (this.esLibroDigital && this.archivoDigitalPendiente) {
        this.procesandoArchivoDigital = true;
        this.progresoArchivoDigital = 0;
        const nombreArchivo = this.archivoDigitalPendiente.name;
        const archivoUrl = await this.portadasStorageService.subirArchivoDigital(
          this.archivoDigitalPendiente,
          (porcentaje) => {
            this.progresoArchivoDigital = porcentaje;
            this.estadoArchivoDigital = `Subiendo ${nombreArchivo}: ${porcentaje}%`;
          }
        );
        comicBase.archivoUrl = archivoUrl;
        comicBase.tipoArchivo = 'pdf';
        comicBase.tamanoMb = this.comic.tamanoMb;
      }

      let comicGuardado: IComic;

      if (this.esEdicion) {
        await this.comicsService.updateComic(this.id, comicBase);
        comicGuardado = { ...comicBase, id: this.id };
      } else {
        comicGuardado = await this.comicsService.createComic(comicBase);
      }

      this.portadaPendiente = null;
      this.portadaPendienteDataUrl = null;
      this.archivoDigitalPendiente = null;
      this.estadoPortada = 'La imagen se optimiza automaticamente antes de subirse.';
      this.estadoArchivoDigital = 'Selecciona el PDF que se descargara desde el detalle del cliente.';
      this.progresoArchivoDigital = null;
      this.liberarVistaPrevia();
      await this.router.navigate(['/admin/gestion-comics']);
    } catch (error) {
      console.error('Error guardando comic:', error);
      const alert = await this.alertController.create({
        header: 'Error',
        message: this.obtenerMensajeErrorGuardado(error),
        buttons: ['OK']
      });
      await alert.present();
    } finally {
      this.guardando = false;
      this.procesandoArchivoDigital = false;
      await loading.dismiss();
    }
  }

  private formatearTamano(bytes: number): string {
    if (bytes < 1024) {
      return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(0)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  private obtenerMensajeErrorGuardado(error: unknown): string {
    const mensaje = error instanceof Error ? error.message : String(error ?? '');

    if (mensaje.includes('storage/unauthorized')) {
      return 'Firebase Storage no permitio subir el archivo. Revisa las reglas de permisos del Storage.';
    }

    if (mensaje.includes('storage/canceled')) {
      return 'La subida del archivo fue cancelada.';
    }

    if (mensaje.includes('storage/quota-exceeded')) {
      return 'Firebase Storage supero la cuota disponible para subir archivos.';
    }

    if (mensaje.includes('storage/retry-limit-exceeded')) {
      return 'La red no logro completar la subida del PDF. Intenta con una conexion mas estable o un PDF mas liviano.';
    }

    if (mensaje.includes('/Portada/subir')) {
      return 'Falta levantar el backend actualizado con el endpoint local POST /api/Portada/subir para guardar imagenes de portada.';
    }

    if (mensaje.includes('/ArchivoDigital/subir')) {
      return 'Falta crear el endpoint local POST /api/ArchivoDigital/subir en el backend para guardar PDFs en la computadora servidor.';
    }

    if (mensaje.includes('Codigo 404')) {
      return 'El backend local no encontro el endpoint solicitado. Reinicia la API en http://localhost:5078 para cargar los cambios nuevos.';
    }

    if (mensaje.includes('No se pudo conectar con el servidor local')) {
      return 'No se pudo conectar con el backend local. Verifica que la API este corriendo en http://localhost:5078.';
    }

    return mensaje || 'No se pudo guardar el recurso o subir el archivo digital.';
  }

  private liberarVistaPrevia() {
    if (!this.vistaPreviaPortada) {
      return;
    }

    URL.revokeObjectURL(this.vistaPreviaPortada);
    this.vistaPreviaPortada = '';
  }

  private aplicarReglasPorTipo(sobrescribirDefaults: boolean = true): void {
    this.comic.version = this.comic.tipoObjeto ?? 'libro_fisico';

    if (this.esLibroDigital) {
      this.comic.stock = 0;
      this.comic.permitePrestamo = false;
      this.comic.permiteDescarga = true;
      this.comic.ubicacion = '';
      this.comic.estado = this.comic.estado === 'prestado' ? 'disponible' : (this.comic.estado || 'disponible');

      if (sobrescribirDefaults && !this.comic.tipoArchivo) {
        this.comic.tipoArchivo = 'pdf';
      }
      return;
    }

    this.comic.archivoUrl = '';
    this.comic.tipoArchivo = null;
    this.comic.tamanoMb = null;
    this.comic.permiteDescarga = false;

    if (this.esEquipoInstitucion) {
      this.comic.autor = '';
      this.comic.editorial = '';
      this.comic.numeroSaga = '';
      this.comic.edicion = '';
      this.comic.permitePrestamo = true;

      if (sobrescribirDefaults && (!this.comic.stock || this.comic.stock < 1)) {
        this.comic.stock = 1;
      }
      return;
    }

    if (this.esLibroFisico) {
      this.comic.permitePrestamo = true;

      if (sobrescribirDefaults && this.comic.stock < 0) {
        this.comic.stock = 0;
      }
    }
  }

  private async subirPortadaEnSegundoPlano(comic: IComic): Promise<void> {
    if (!this.portadaPendiente) {
      return;
    }

    const archivo = this.portadaPendiente;

    try {
      const portadaUrl = await this.portadasStorageService.subirPortada(archivo, true);
      await this.comicsService.updateComic(comic.id, {
        ...comic,
        portada: portadaUrl,
        portadaRemota: portadaUrl
      });
      this.comicsService.removePortadaLocal(comic.id);
    } catch (error) {
      console.warn('La portada quedó en modo local por un problema al subirla:', error);
    }
  }
}
