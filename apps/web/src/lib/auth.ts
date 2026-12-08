'use client';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001';

const ACCESS_TOKEN_KEY = 'ecom.accessToken';
const REFRESH_TOKEN_KEY = 'ecom.refreshToken';

export type AuthUser = Readonly<{
  id: string;
  email: string;
  roles: readonly string[];
  permissions: readonly string[];
}>;

export type AuthSession = Readonly<{
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthUser;
}>;

export type ApiError = Readonly<{ status: number; message: string }>;

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

function storage(): Storage | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  return window.localStorage;
}

export function getAccessToken(): string | undefined {
  return storage()?.getItem(ACCESS_TOKEN_KEY) ?? undefined;
}

export function getRefreshToken(): string | undefined {
  return storage()?.getItem(REFRESH_TOKEN_KEY) ?? undefined;
}

function saveSession(session: AuthSession): void {
  const store = storage();
  if (!store) {
    return;
  }
  store.setItem(ACCESS_TOKEN_KEY, session.accessToken);
  store.setItem(REFRESH_TOKEN_KEY, session.refreshToken);
}

export function clearSession(): void {
  const store = storage();
  if (!store) {
    return;
  }
  store.removeItem(ACCESS_TOKEN_KEY);
  store.removeItem(REFRESH_TOKEN_KEY);
}

async function parseError(response: Response): Promise<ApiRequestError> {
  try {
    const body = (await response.json()) as { message?: unknown };
    const message =
      typeof body.message === 'string'
        ? body.message
        : Array.isArray(body.message)
          ? body.message.join(', ')
          : `Request failed with status ${response.status}`;
    return new ApiRequestError(response.status, message);
  } catch {
    return new ApiRequestError(
      response.status,
      `Request failed with status ${response.status}`,
    );
  }
}

async function refreshSession(): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    return false;
  }

  const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  if (!response.ok) {
    clearSession();
    return false;
  }

  const session = (await response.json()) as AuthSession;
  saveSession(session);
  return true;
}

/**
 * Calls the API with the stored access token. A 401 triggers exactly one
 * refresh attempt before the original request is retried.
 */
export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  retry = true,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('content-type') && init.body) {
    headers.set('content-type', 'application/json');
  }
  const accessToken = getAccessToken();
  if (accessToken) {
    headers.set('authorization', `Bearer ${accessToken}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (response.status === 401 && retry && getRefreshToken()) {
    if (await refreshSession()) {
      return apiFetch<T>(path, init, false);
    }
  }

  if (!response.ok) {
    throw await parseError(response);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export async function register(
  email: string,
  password: string,
): Promise<Readonly<{ id: string; email: string }>> {
  return apiFetch(
    '/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    },
    false,
  );
}

export async function login(
  email: string,
  password: string,
): Promise<AuthSession> {
  const session = await apiFetch<AuthSession>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    },
    false,
  );
  saveSession(session);
  return session;
}

export async function logout(): Promise<void> {
  const refreshToken = getRefreshToken();
  try {
    await apiFetch(
      '/auth/logout',
      {
        method: 'POST',
        body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      },
      false,
    );
  } finally {
    clearSession();
  }
}

export async function fetchMe(): Promise<AuthUser> {
  return apiFetch<AuthUser>('/auth/me');
}
