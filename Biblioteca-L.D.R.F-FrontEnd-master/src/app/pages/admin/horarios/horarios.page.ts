import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HorariosSeccionesService } from '../../../services/horarios-secciones';
import { IHorarioSeccion } from '../../../../models/horario-seccion.model';
import {
  AlertController, IonBadge, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput,
  IonItem, IonLabel, IonList, IonSelect, IonSelectOption, IonTitle, IonToolbar, LoadingController
} from '@ionic/angular/standalone';

@Component({
  selector: 'app-horarios',
  standalone: true,
  imports: [FormsModule, IonBadge, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonList, IonSelect, IonSelectOption, IonTitle, IonToolbar],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/admin/dashboard"></ion-back-button></ion-buttons>
        <ion-title>Horarios por seccion</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-list>
        <ion-item><ion-input label="Seccion" labelPlacement="floating" [(ngModel)]="nuevo.seccion"></ion-input></ion-item>
        <ion-item>
          <ion-select label="Dia" labelPlacement="floating" [(ngModel)]="nuevo.diaSemana">
            <ion-select-option value="lunes">Lunes</ion-select-option>
            <ion-select-option value="martes">Martes</ion-select-option>
            <ion-select-option value="miercoles">Miercoles</ion-select-option>
            <ion-select-option value="jueves">Jueves</ion-select-option>
            <ion-select-option value="viernes">Viernes</ion-select-option>
          </ion-select>
        </ion-item>
        <ion-item><ion-input label="Hora inicio" labelPlacement="floating" type="time" [(ngModel)]="nuevo.horaInicio"></ion-input></ion-item>
        <ion-item><ion-input label="Hora fin" labelPlacement="floating" type="time" [(ngModel)]="nuevo.horaFin"></ion-input></ion-item>
        <ion-item>
          <ion-select label="Estado" labelPlacement="floating" [(ngModel)]="nuevo.estado" (ngModelChange)="onEstadoChange($event)">
            <ion-select-option value="clase">Clase</ion-select-option>
            <ion-select-option value="libre">Libre</ion-select-option>
            <ion-select-option value="receso">Receso</ion-select-option>
          </ion-select>
        </ion-item>
        @if (requiereDatosClase) {
          <ion-item><ion-input label="Materia" labelPlacement="floating" [(ngModel)]="nuevo.materia"></ion-input></ion-item>
          <ion-item><ion-input label="Docente" labelPlacement="floating" [(ngModel)]="nuevo.docente"></ion-input></ion-item>
          <ion-item><ion-input label="Aula" labelPlacement="floating" [(ngModel)]="nuevo.aula"></ion-input></ion-item>
        }
        <ion-button expand="block" (click)="guardar()">Registrar horario</ion-button>
      </ion-list>
      <ion-list>
        @for (horario of horarios; track horario.idHorario) {
          <ion-item>
            <ion-label>
              <h2>{{ horario.seccion }} - {{ horario.diaSemana }}</h2>
              <p>{{ horario.horaInicio }} a {{ horario.horaFin }}</p>
              <p>{{ horario.materia || 'Sin materia' }} | {{ horario.docente || 'Sin docente' }} | {{ horario.aula || 'Sin aula' }}</p>
            </ion-label>
            <ion-badge color="primary">{{ horario.estado }}</ion-badge>
            <ion-button slot="end" fill="clear" color="danger" (click)="confirmarEliminar(horario)">
              Eliminar
            </ion-button>
          </ion-item>
        } @empty {
          <ion-item><ion-label class="ion-text-center">No hay horarios registrados</ion-label></ion-item>
        }
      </ion-list>
    </ion-content>
  `
})
export class HorariosPage {
  private horariosService = inject(HorariosSeccionesService);
  private alertController = inject(AlertController);
  private loadingController = inject(LoadingController);
  public horarios: IHorarioSeccion[] = [];
  public nuevo: IHorarioSeccion = {
    idHorario: 0,
    seccion: '',
    diaSemana: 'lunes',
    horaInicio: '07:00',
    horaFin: '08:00',
    materia: '',
    docente: '',
    aula: '',
    estado: 'clase',
    observaciones: ''
  };

  ionViewWillEnter() { this.cargar(); }

  get requiereDatosClase(): boolean {
    return this.nuevo.estado === 'clase';
  }

  cargar() {
    this.horariosService.getHorarios()
      .then(horarios => this.horarios = horarios)
      .catch(error => console.error(error));
  }

  onEstadoChange(estado: string) {
    this.nuevo.estado = estado;

    if (!this.requiereDatosClase) {
      this.nuevo.materia = null;
      this.nuevo.docente = null;
      this.nuevo.aula = null;
    }
  }

  async guardar() {
    if (!this.nuevo.seccion || !this.nuevo.horaInicio || !this.nuevo.horaFin || !this.nuevo.estado) {
      await this.mostrarAlerta('Datos incompletos', 'Completa seccion, horas y estado del bloque.');
      return;
    }

    const horario: IHorarioSeccion = {
      ...this.nuevo,
      materia: this.requiereDatosClase ? this.nuevo.materia : null,
      docente: this.requiereDatosClase ? this.nuevo.docente : null,
      aula: this.requiereDatosClase ? this.nuevo.aula : null
    };

    const loading = await this.loadingController.create({
      message: 'Guardando horario...'
    });
    await loading.present();

    try {
      await this.horariosService.createHorario(horario);
      this.resetFormulario();
      this.cargar();
      await this.mostrarAlerta('Horario guardado', 'El bloque se registro correctamente.');
    } catch (error) {
      console.error(error);
      await this.mostrarAlerta('Error', this.obtenerMensajeError(error));
    } finally {
      await loading.dismiss();
    }
  }

  async confirmarEliminar(horario: IHorarioSeccion) {
    const alert = await this.alertController.create({
      header: 'Eliminar horario',
      message: `Se eliminara el bloque de ${horario.seccion} el dia ${horario.diaSemana}.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: () => this.eliminar(horario)
        }
      ]
    });

    await alert.present();
  }

  private async eliminar(horario: IHorarioSeccion) {
    if (!horario.idHorario) {
      await this.mostrarAlerta('Error', 'No se pudo identificar el horario para eliminar.');
      return;
    }

    const loading = await this.loadingController.create({
      message: 'Eliminando horario...'
    });
    await loading.present();

    try {
      await this.horariosService.deleteHorario(horario.idHorario);
      this.cargar();
      await this.mostrarAlerta('Horario eliminado', 'El bloque se elimino correctamente.');
    } catch (error) {
      console.error(error);
      await this.mostrarAlerta('Error', this.obtenerMensajeError(error));
    } finally {
      await loading.dismiss();
    }
  }

  private resetFormulario() {
    this.nuevo = {
      idHorario: 0,
      seccion: '',
      diaSemana: this.nuevo.diaSemana,
      horaInicio: this.nuevo.horaInicio,
      horaFin: this.nuevo.horaFin,
      materia: '',
      docente: '',
      aula: '',
      estado: 'clase',
      observaciones: ''
    };
  }

  private async mostrarAlerta(header: string, message: string) {
    const alert = await this.alertController.create({
      header,
      message,
      buttons: ['OK']
    });
    await alert.present();
  }

  private obtenerMensajeError(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }

    const respuesta = error as { error?: { title?: string; message?: string }; message?: string };
    return respuesta?.error?.message
      ?? respuesta?.error?.title
      ?? respuesta?.message
      ?? 'No se pudo guardar el horario. Revisa que la API este corriendo en el puerto 5078.';
  }
}
