import { Component, inject } from '@angular/core';
import { DescargasService } from '../../../services/descargas';
import { IDescarga } from '../../../../models/descarga.model';
import {
  IonBadge, IonBackButton, IonButtons, IonContent, IonHeader, IonItem,
  IonLabel, IonList, IonTitle, IonToolbar
} from '@ionic/angular/standalone';

@Component({
  selector: 'app-descargas',
  standalone: true,
  imports: [IonBadge, IonBackButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonTitle, IonToolbar],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/admin/dashboard"></ion-back-button></ion-buttons>
        <ion-title>Descargas digitales</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-list>
        @for (descarga of descargas; track descarga.idDescarga) {
          <ion-item>
            <ion-label>
              <h2>Descarga #{{ descarga.idDescarga }}</h2>
              <p>Usuario: {{ descarga.idUsuario }} | Producto: {{ descarga.idProducto }}</p>
              <p>{{ descarga.dispositivo || 'Sin dispositivo' }} | {{ descarga.ipDescarga || 'Sin IP' }}</p>
              <p>{{ descarga.observaciones || 'Sin observaciones' }}</p>
            </ion-label>
            <ion-badge color="primary">{{ descarga.fechaDescarga || 'sin fecha' }}</ion-badge>
          </ion-item>
        } @empty {
          <ion-item><ion-label class="ion-text-center">No hay descargas registradas</ion-label></ion-item>
        }
      </ion-list>
    </ion-content>
  `
})
export class DescargasPage {
  private descargasService = inject(DescargasService);
  public descargas: IDescarga[] = [];

  ionViewWillEnter() {
    this.descargasService.getDescargas()
      .then(descargas => this.descargas = descargas)
      .catch(error => console.error(error));
  }
}
