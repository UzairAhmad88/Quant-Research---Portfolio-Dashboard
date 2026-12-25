/**
 * Optional FastAPI backend (local development or Docker).
 * On Vercel no backend is deployed, so calls fail at once and the browser calculates the result.
 */
const configured = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL;
export const API_BASE_URL: string = configured || (import.meta.env.DEV ? 'http://localhost:8000/api/v1' : '/api/v1');
export const backendEnabled = Boolean(configured) || import.meta.env.DEV;

export function backendFetch(input: string, init?: RequestInit): Promise<Response> {
  return backendEnabled ? fetch(input, init) : Promise.reject(new Error('No backend is configured.'));
}
