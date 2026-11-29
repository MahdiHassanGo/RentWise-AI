import { getApiBaseUrl } from './api-url';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly requestId?: string;
  public readonly fields?: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    requestId?: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.fields = fields;
  }
}

let cachedCsrfToken: string | null = null;

export function setClientCsrfToken(token: string | null): void {
  cachedCsrfToken = token;
}

export async function ensureCsrfToken(): Promise<string> {
  if (cachedCsrfToken) return cachedCsrfToken;
  const res = await fetch(`${getApiBaseUrl()}/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
  });
  const json = (await res.json()) as { data?: { csrfToken?: string } };
  if (!res.ok || !json.data?.csrfToken) {
    throw new ApiError(res.status, 'CSRF_ERROR', 'Unable to obtain CSRF token');
  }
  cachedCsrfToken = json.data.csrfToken;
  return cachedCsrfToken;
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    headers?: Record<string, string>;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };

  if (method !== 'GET') {
    const csrf = await ensureCsrfToken();
    headers['X-CSRF-Token'] = csrf;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    method,
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  const payload = (await res.json().catch(() => ({}))) as {
    data?: T;
    meta?: unknown;
    error?: {
      code?: string;
      message?: string;
      requestId?: string;
      fields?: Record<string, string>;
    };
  };

  if (!res.ok) {
    if (res.status === 403 && payload.error?.message?.toLowerCase().includes('csrf')) {
      cachedCsrfToken = null;
    }
    throw new ApiError(
      res.status,
      payload.error?.code ?? 'API_ERROR',
      payload.error?.message ?? 'Request failed',
      payload.error?.requestId,
      payload.error?.fields,
    );
  }

  return payload as T;
}
