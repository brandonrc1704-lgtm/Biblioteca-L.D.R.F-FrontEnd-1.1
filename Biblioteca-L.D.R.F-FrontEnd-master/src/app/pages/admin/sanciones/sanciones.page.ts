import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { SancionesService } from '../../../services/sanciones';
import { ISancion } from '../../../../models/sancion.model';
import {
  IonBadge, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput,
  IonItem, IonLabel, IonList, IonSelect, IonSelectOption, IonTitle, IonToolbar
} from '@ionic/angular/standalone';

@Component({
  selector: 'app-sanciones',
  standalone: true,
  imports: [FormsModule, IonBadge, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonList, IonSelect, IonSelectOption, IonTitle, IonToolbar],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/admin/dashboard"></ion-back-button></ion-buttons>
        <ion-title>Sanciones</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-list>
        <ion-item><ion-input label="Id usuario" labelPlacement="floating" type="number" [(ngModel)]="nueva.idUsuario"></ion-input></ion-item>
        <ion-item><ion-input label="Id prestamo" labelPlacement="floating" type="number" [(ngModel)]="nueva.idPrestamo"></ion-input></ion-item>
        <ion-item><ion-input label="Motivo" labelPlacement="floating" [(ngModel)]="nueva.motivo"></ion-input></ion-item>
        <ion-item><ion-input label="Dias" labelPlacement="floating" type="number" [(ngModel)]="nueva.diasSancion"></ion-input></ion-item>
        <ion-item><ion-input label="Fecha fin" labelPlacement="floating" type="date" [(ngModel)]="nueva.fechaFin"></ion-input></ion-item>
        <ion-item>
          <ion-select label="Estado" labelPlacement="floating" [(ngModel)]="nueva.estado">
            <ion-select-option value="activa">Activa</ion-select-option>
            <ion-select-option value="cumplida">Cumplida</ion-select-option>
            <ion-select-option value="anulada">Anulada</ion-select-option>
          </ion-select>
        </ion-item>
        <ion-item><ion-input label="Observaciones" labelPlacement="floating" [(ngModel)]="nueva.observaciones"></ion-input></ion-item>
        <ion-button expand="block" (click)="guardar()">Registrar sancion</ion-button>
      </ion-list>
      <ion-list>
        @for (sancion of sanciones; track sancion.idSancion) {
          <ion-item>
            <ion-label>
              <h2>{{ sancion.motivo }}</h2>
              <p>Usuario: {{ sancion.idUsuario }} | Prestamo: {{ sancion.idPrestamo || 'N/A' }}</p>
              <p>{{ sancion.diasSancion }} dias | Fin: {{ sancion.fechaFin }}</p>
            </ion-label>
            <ion-badge color="warning">{{ sancion.estado }}</ion-badge>
            @if (sancion.estado === 'activa') {
              <ion-button slot="end" fill="outline" color="success" (click)="levantar(sancion)">Levantar</ion-button>
            }
          </ion-item>
        } @empty {
          <ion-item><ion-label class="ion-text-center">No hay sanciones registradas</ion-label></ion-item>
        }
      </ion-list>
    </ion-content>
  `
})
export class SancionesPage {
  private sancionesService = inject(SancionesService);
  private route = inject(ActivatedRoute);
  public sanciones: ISancion[] = [];
  public nueva: ISancion = {
    idSancion: 0,
    idUsuario: 0,
    idPrestamo: null,
    motivo: '',
    diasSancion: 1,
    fechaFin: new Date().toISOString().split('T')[0],
    estado: 'activa',
    observaciones: ''
  };

  ionViewWillEnter() {
    this.aplicarParametrosRuta();
    this.cargar();
  }

  cargar() {
    this.sancionesService.getSanciones()
      .then(sanciones => this.sanciones = sanciones)
      .catch(error => console.error(error));
  }

  guardar() {
    this.sancionesService.createSancion(this.nueva)
      .then(() => {
        this.nueva = { ...this.nueva, idSancion: 0, motivo: '', observaciones: '' };
        this.cargar();
      })
      .catch(error => console.error(error));
  }

  levantar(sancion: ISancion) {
    const hoy = this.fechaActualCostaRica();
    this.sancionesService.updateSancion(sancion.idSancion, {
      ...sancion,
      estado: 'cumplida',
      fechaFin: hoy,
      observaciones: `${sancion.observaciones ?? ''} Sancion levantada por administracion.`.trim()
    })
      .then(() => this.cargar())
      .catch(error => console.error(error));
  }

  private aplicarParametrosRuta() {
    const params = this.route.snapshot.queryParamMap;
    const idUsuario = Number(params.get('idUsuario'));
    const idPrestamo = Number(params.get('idPrestamo'));

    if (idUsuario > 0) {
      this.nueva.idUsuario = idUsuario;
    }

    if (idPrestamo > 0) {
      this.nueva.idPrestamo = idPrestamo;
    }

    if ((idUsuario > 0 || idPrestamo > 0) && !this.nueva.motivo) {
      this.nueva.motivo = 'Sancion por prestamo';
    }
  }

  private fechaActualCostaRica(): string {
    const partes = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Costa_Rica',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());
    const valor = (tipo: string) => partes.find(parte => parte.type === tipo)?.value ?? '';
    return `${valor('year')}-${valor('month')}-${valor('day')}`;
  }
}
