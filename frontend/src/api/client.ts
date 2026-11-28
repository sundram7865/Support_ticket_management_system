export interface FieldError {
  field: string;
  message: string;
}

/** Error thrown for every non-2xx response, carrying the API's `{ code, message, details }`. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: FieldError[];

  constructor(status: number, code: string, message: string, details: FieldError[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** `{ title: 'Title must be at least 5 characters', ... }` for inline form errors. */
  fieldErrors(): Record<string, string> {
    return Object.fromEntries(this.details.map((detail) => [detail.field, detail.message]));
  }
}

let unauthorizedHandler: (() => void) | null = null;

/** Called when an authenticated request returns 401 (expired session) so the app can log out. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

type QueryValue = string | number | boolean | null | undefined;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: object;
}

export interface ApiResult<T, M = undefined> {
  data: T;
  meta: M;
}

export async function apiRequest<T, M = undefined>(
  path: string,
  { method = 'GET', body, query }: RequestOptions = {},
): Promise<ApiResult<T, M>> {
  const url = new URL(`/api${path}`, window.location.origin);
  for (const [key, value] of Object.entries((query ?? {}) as Record<string, QueryValue>)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      credentials: 'include', // send the httpOnly auth cookie
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server. Check your connection and try again.');
  }

  if (response.status === 204) return { data: undefined as T, meta: undefined as M };

  const payload = (await response.json().catch(() => null)) as
    | { success: true; data: T; meta?: M }
    | { success: false; error: { code: string; message: string; details?: FieldError[] } }
    | null;

  if (!response.ok || !payload || !payload.success) {
    const error = payload && !payload.success ? payload.error : undefined;
    if (response.status === 401 && !path.startsWith('/auth/')) unauthorizedHandler?.();
    throw new ApiError(
      response.status,
      error?.code ?? 'UNKNOWN_ERROR',
      error?.message ?? `Request failed with status ${response.status}`,
      error?.details,
    );
  }

  return { data: payload.data, meta: payload.meta as M };
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Something went wrong';
}
