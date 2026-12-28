import { auth } from './firebase';

let authToken: string | null = null;
let userLocaleHeaders: { countryCode?: string; currencyCode?: string } = {};

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setUserLocaleHeaders(countryCode: string, currencyCode: string): void {
  userLocaleHeaders = { countryCode, currencyCode };
}

async function resolveBearerToken(forceRefresh = false): Promise<string | null> {
  if (auth.currentUser) {
    try {
      const fresh = await auth.currentUser.getIdToken(forceRefresh);
      if (fresh) {
        authToken = fresh;
        return fresh;
      }
    } catch {
      // Fall back to cached token below
    }
  }
  return authToken;
}

export interface ApiRequestOptions extends RequestInit {
  timeoutMs?: number;
}

export function isAbortOrCancelError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name;
  return name === 'AbortError' || name === 'NexoraCancelError';
}

export async function apiRequest<T = Record<string, unknown>>(
  path: string,
  options: ApiRequestOptions = {},
  _retried = false
): Promise<T> {
  const { timeoutMs, signal: externalSignal, ...fetchOptions } = options;
  const headers = new Headers(fetchOptions.headers);
  if (!headers.has('Content-Type') && fetchOptions.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'NexoraFintech');
  const token = await resolveBearerToken(false);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (userLocaleHeaders.countryCode) {
    headers.set('X-Nexora-Country', userLocaleHeaders.countryCode);
  }
  if (userLocaleHeaders.currencyCode) {
    headers.set('X-Nexora-Currency', userLocaleHeaders.currencyCode);
  }

  let controller: AbortController | null = null;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let timedOut = false;

  const onExternalAbort = () => {
    controller?.abort();
  };

  if (typeof timeoutMs === 'number' && timeoutMs > 0) {
    controller = new AbortController();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller?.abort();
    }, timeoutMs);
  }

  const effectiveSignal = controller ? controller.signal : externalSignal;

  let response: Response;
  try {
    response = await fetch(path, {
      ...fetchOptions,
      signal: effectiveSignal,
      credentials: 'include',
      headers,
    });
  } catch (err) {
    if (timedOut) {
      const timeoutErr = new Error('Request timed out. Please tap Retry.');
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    if (isAbortOrCancelError(err)) {
      const cancelErr = new Error('Request canceled.');
      cancelErr.name = 'NexoraCancelError';
      throw cancelErr;
    }
    throw err;
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
    if (externalSignal && controller) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  if (response.status === 401 && !_retried && auth.currentUser) {
    const refreshed = await resolveBearerToken(true);
    if (refreshed) {
      return apiRequest<T>(path, options, true);
    }
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  return data as T;
}
