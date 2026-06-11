const HASH_PREFIX = 'sha256$';
const ENCRYPTED_PREFIX = 'enc:v1:';
const CEDULA_KEY = 'biblioteca-ldrf';

export async function protegerClave(clave: string | null | undefined): Promise<string> {
  const valor = (clave ?? '').trim();
  if (!valor || esClaveProtegida(valor)) {
    return valor;
  }

  const bytes = new TextEncoder().encode(valor);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return `${HASH_PREFIX}${hashArray.map(byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

export async function claveCoincide(claveIngresada: string, claveGuardada: string | null | undefined): Promise<boolean> {
  const guardada = (claveGuardada ?? '').trim();
  if (!guardada) {
    return false;
  }

  if (!esClaveProtegida(guardada)) {
    return guardada === claveIngresada;
  }

  return guardada === await protegerClave(claveIngresada);
}

export function protegerCedula(cedula: string | null | undefined): string {
  const valor = (cedula ?? '').trim();
  if (!valor || esCedulaProtegida(valor)) {
    return valor;
  }

  const bytes = Array.from(new TextEncoder().encode(valor));
  const keyBytes = Array.from(new TextEncoder().encode(CEDULA_KEY));
  const cifrado = bytes.map((byte, index) => byte ^ keyBytes[index % keyBytes.length]);
  return `${ENCRYPTED_PREFIX}${btoa(String.fromCharCode(...cifrado))}`;
}

export function revelarCedula(cedula: string | null | undefined): string {
  const valor = (cedula ?? '').trim();
  if (!esCedulaProtegida(valor)) {
    return valor;
  }

  try {
    const payload = valor.slice(ENCRYPTED_PREFIX.length);
    const bytes = Array.from(atob(payload), char => char.charCodeAt(0));
    const keyBytes = Array.from(new TextEncoder().encode(CEDULA_KEY));
    const descifrado = bytes.map((byte, index) => byte ^ keyBytes[index % keyBytes.length]);
    return new TextDecoder().decode(new Uint8Array(descifrado));
  } catch {
    return '';
  }
}

export function esClaveProtegida(clave: string | null | undefined): boolean {
  return (clave ?? '').startsWith(HASH_PREFIX);
}

export function esCedulaProtegida(cedula: string | null | undefined): boolean {
  return (cedula ?? '').startsWith(ENCRYPTED_PREFIX);
}
