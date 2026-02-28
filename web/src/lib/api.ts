const BASE = '';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

const jsonHeaders = { 'Content-Type': 'application/json' };

export async function get<T = unknown>(path: string): Promise<T> {
  return request<T>(path);
}

export async function post<T = unknown>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: 'POST', headers: jsonHeaders, body: JSON.stringify(body) });
}

export async function put<T = unknown>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: 'PUT', headers: jsonHeaders, body: JSON.stringify(body) });
}

export async function deleteRequest<T = unknown>(path: string): Promise<T> {
  return request<T>(path, { method: 'DELETE' });
}
