interface ApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}

interface ApiErrorBody {
  error?: { message?: string };
}

// All dashboard requests go to /api/*, which Next proxies to the Node backend.
export async function api<T = unknown>(path: string, { method = 'GET', body }: ApiOptions = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'include',
  });
  const data = (await res.json().catch(() => null)) as (T & ApiErrorBody) | null;

  if (res.status === 401 && !path.startsWith('/auth/') && typeof window !== 'undefined') {
    window.location.href = '/login';
    throw new Error('Please sign in again.');
  }
  if (!res.ok) throw new Error(data?.error?.message || 'Something went wrong. Please try again.');
  return data as T;
}

// Turns anything thrown into a message the UI can show.
export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}
