import { Injectable } from '@angular/core';
import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { FirebaseStorage, getDownloadURL, getStorage, ref, uploadBytes, uploadBytesResumable } from 'firebase/storage';
import { environment } from '../../environments/environment';
import { API_BASE_URL, buildApiUrl } from './api';

@Injectable({
  providedIn: 'root'
})
export class PortadasStorageService {

  private readonly app: FirebaseApp;
  private readonly storage: FirebaseStorage;
  private readonly maxDimension = 1280;
  private readonly outputQuality = 0.72;
  private readonly maxFileSizeBytes = 450 * 1024;
  private readonly uploadTimeoutMs = 10000;

  constructor() {
    this.app = getApps()[0] ?? initializeApp(environment.firebaseConfig);
    this.storage = getStorage(this.app);
  }

  async prepararPortada(archivo: File): Promise<File> {
    return this.optimizarImagen(archivo);
  }

  async convertirPortadaADataUrl(archivo: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
          return;
        }

        reject(new Error('No se pudo convertir la portada a texto.'));
      };

      reader.onerror = () => reject(new Error('No se pudo leer la portada.'));
      reader.readAsDataURL(archivo);
    });
  }

  async subirPortada(archivo: File, yaOptimizada: boolean = false): Promise<string> {
    return this.subirPortadaLocal(archivo, yaOptimizada);
  }

  async subirPortadaFirebase(archivo: File, yaOptimizada: boolean = false): Promise<string> {
    const archivoOptimizado = yaOptimizada ? archivo : await this.optimizarImagen(archivo);
    const extension = this.obtenerExtension(archivoOptimizado.type, archivo.name);
    const nombreBase = this.normalizarNombre(archivo.name);
    const rutaArchivo = `comics/${Date.now()}-${nombreBase}.${extension}`;
    const referencia = ref(this.storage, rutaArchivo);

    await Promise.race([
      uploadBytes(referencia, archivoOptimizado, {
        contentType: archivoOptimizado.type,
        cacheControl: 'public,max-age=31536000,immutable'
      }),
      this.crearTimeoutSubida()
    ]);

    return getDownloadURL(referencia);
  }

  private async subirPortadaLocal(archivo: File, yaOptimizada: boolean = false): Promise<string> {
    const archivoOptimizado = yaOptimizada ? archivo : await this.optimizarImagen(archivo);
    const formData = new FormData();
    formData.append('archivo', archivoOptimizado);

    const response = await fetch(buildApiUrl('/Portada/subir'), {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      throw new Error(`El servidor local no acepto la portada. Codigo ${response.status}: ${await response.text()}`);
    }

    const respuesta = await response.json();
    const portadaUrl = respuesta.portadaUrl ?? respuesta.archivoUrl ?? respuesta.url ?? respuesta.ruta;

    if (!portadaUrl) {
      throw new Error('El servidor local subio la portada pero no devolvio la ruta del archivo.');
    }

    return this.normalizarUrlArchivoLocal(portadaUrl);
  }

  async subirArchivoDigital(archivo: File, onProgreso?: (porcentaje: number) => void): Promise<string> {
    return this.subirArchivoDigitalLocal(archivo, onProgreso);
  }

  async subirArchivoDigitalFirebase(archivo: File, onProgreso?: (porcentaje: number) => void): Promise<string> {
    const extension = this.obtenerExtensionDocumento(archivo);
    const nombreBase = this.normalizarNombre(archivo.name);
    const rutaArchivo = `libros-digitales/${Date.now()}-${nombreBase}.${extension}`;
    const referencia = ref(this.storage, rutaArchivo);

    const tarea = uploadBytesResumable(referencia, archivo, {
      contentType: archivo.type || this.obtenerContentTypeDocumento(extension),
      cacheControl: 'private,max-age=3600'
    });

    await new Promise<void>((resolve, reject) => {
      tarea.on(
        'state_changed',
        (snapshot) => {
          const porcentaje = snapshot.totalBytes > 0
            ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
            : 0;
          onProgreso?.(porcentaje);
        },
        reject,
        () => resolve()
      );
    });

    onProgreso?.(100);
    return getDownloadURL(tarea.snapshot.ref);
  }

  private subirArchivoDigitalLocal(archivo: File, onProgreso?: (porcentaje: number) => void): Promise<string> {
    const formData = new FormData();
    formData.append('archivo', archivo);

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();

      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable) {
          return;
        }

        onProgreso?.(Math.round((event.loaded / event.total) * 100));
      };

      xhr.onload = () => {
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error(`El servidor local no acepto el PDF. Codigo ${xhr.status}: ${xhr.responseText || xhr.statusText}`));
          return;
        }

        try {
          const respuesta = JSON.parse(xhr.responseText || '{}');
          const archivoUrl = respuesta.archivoUrl ?? respuesta.url ?? respuesta.ruta;

          if (!archivoUrl) {
            reject(new Error('El servidor local subio el PDF pero no devolvio la ruta del archivo.'));
            return;
          }

          onProgreso?.(100);
          resolve(this.normalizarUrlArchivoLocal(archivoUrl));
        } catch (error) {
          reject(new Error('El servidor local no devolvio una respuesta valida para el archivo digital.'));
        }
      };

      xhr.onerror = () => reject(new Error('No se pudo conectar con el servidor local para subir el PDF.'));
      xhr.open('POST', buildApiUrl('/ArchivoDigital/subir'));
      xhr.send(formData);
    });
  }

  private normalizarUrlArchivoLocal(url: string): string {
    if (/^https?:\/\//i.test(url)) {
      return url;
    }

    const apiOrigin = new URL(API_BASE_URL).origin;
    const ruta = url.startsWith('/') ? url : `/${url}`;
    return `${apiOrigin}${ruta}`;
  }

  private crearTimeoutSubida(): Promise<never> {
    return new Promise((_, reject) => {
      window.setTimeout(() => {
        reject(new Error('La subida de la portada tardó demasiado.'));
      }, this.uploadTimeoutMs);
    });
  }

  private async optimizarImagen(archivo: File): Promise<File> {
    if (!archivo.type.startsWith('image/')) {
      return archivo;
    }

    const imagen = await this.cargarImagen(archivo);
    const { width, height } = this.calcularDimensiones(imagen.width, imagen.height);

    if (width === imagen.width && height === imagen.height && archivo.size <= this.maxFileSizeBytes) {
      return archivo;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');
    if (!context) {
      return archivo;
    }

    context.drawImage(imagen, 0, 0, width, height);

    const outputType = this.resolverTipoSalida(archivo.type);
    const blob = await new Promise<Blob | null>((resolve) => {
      const quality = outputType === 'image/png' ? undefined : this.outputQuality;
      canvas.toBlob(resolve, outputType, quality);
    });

    if (!blob) {
      return archivo;
    }

    return new File([blob], this.reescribirNombre(archivo.name, outputType), {
      type: outputType,
      lastModified: Date.now()
    });
  }

  private cargarImagen(archivo: File): Promise<HTMLImageElement> {
    const objectUrl = URL.createObjectURL(archivo);

    return new Promise((resolve, reject) => {
      const imagen = new Image();

      imagen.onload = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(imagen);
      };

      imagen.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('No se pudo leer la imagen seleccionada.'));
      };

      imagen.src = objectUrl;
    });
  }

  private calcularDimensiones(width: number, height: number): { width: number; height: number } {
    const ladoMayor = Math.max(width, height);

    if (ladoMayor <= this.maxDimension) {
      return { width, height };
    }

    const escala = this.maxDimension / ladoMayor;

    return {
      width: Math.round(width * escala),
      height: Math.round(height * escala)
    };
  }

  private resolverTipoSalida(tipoOriginal: string): string {
    if (tipoOriginal === 'image/gif') {
      return 'image/gif';
    }

    return 'image/webp';
  }

  private obtenerExtension(tipo: string, nombreOriginal: string): string {
    if (tipo === 'image/png') {
      return 'png';
    }

    if (tipo === 'image/webp') {
      return 'webp';
    }

    if (tipo === 'image/gif') {
      return 'gif';
    }

    const extensionActual = nombreOriginal.split('.').pop()?.toLowerCase();
    return extensionActual === 'jpeg' ? 'jpeg' : 'jpg';
  }

  private obtenerExtensionDocumento(archivo: File): string {
    const extensionActual = archivo.name.split('.').pop()?.toLowerCase();

    if (extensionActual === 'epub') {
      return 'epub';
    }

    return 'pdf';
  }

  private obtenerContentTypeDocumento(extension: string): string {
    if (extension === 'epub') {
      return 'application/epub+zip';
    }

    return 'application/pdf';
  }

  private reescribirNombre(nombreOriginal: string, tipo: string): string {
    const nombreSinExtension = nombreOriginal.replace(/\.[^.]+$/, '');
    const extension = this.obtenerExtension(tipo, nombreOriginal);
    return `${nombreSinExtension}.${extension}`;
  }

  private normalizarNombre(nombreOriginal: string): string {
    return nombreOriginal
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'portada';
  }
}
