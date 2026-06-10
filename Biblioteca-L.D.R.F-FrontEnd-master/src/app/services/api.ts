import { Observable, TimeoutError, firstValueFrom, timeout } from 'rxjs';
import { environment } from '../../environments/environment';

export const API_BASE_URL = environment.apiBaseUrl;
export const API_TIMEOUT_MS = environment.apiTimeoutMs;

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export async function firstValueFromWithTimeout<T>(source$: Observable<T>): Promise<T> {
  return firstValueFrom(source$.pipe(timeout(API_TIMEOUT_MS)));
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error(`La API tardó más de ${API_TIMEOUT_MS} ms en responder.`);
    }

    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function isApiTimeoutError(error: unknown): boolean {
  return error instanceof TimeoutError ||
    (error instanceof Error && error.message.includes('La API tardó más de'));
}
