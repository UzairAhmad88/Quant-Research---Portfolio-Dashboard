import { parseApiError } from "../lib/apiClient";
import { API_BASE_URL as API_BASE, backendFetch } from "../lib/backend";



export async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  const response = await backendFetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  if (!response.ok) {
    throw await parseApiError(response);
  }

  return response.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string, options?: RequestInit) => apiFetch<T>(path, { method: "GET", ...options }),
  post: <T>(path: string, body?: any, options?: RequestInit) =>
    apiFetch<T>(path, { method: "POST", body: JSON.stringify(body), ...options }),
  put: <T>(path: string, body?: any, options?: RequestInit) =>
    apiFetch<T>(path, { method: "PUT", body: JSON.stringify(body), ...options }),
  delete: <T>(path: string, options?: RequestInit) => apiFetch<T>(path, { method: "DELETE", ...options }),
};
