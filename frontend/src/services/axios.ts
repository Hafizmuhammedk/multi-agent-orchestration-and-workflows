import axios from 'axios'

// Allow runtime override via environment variable so that the dev server port
// mismatch (5173 vs 5174) and production deployments are handled cleanly.
const configuredBaseURL =
  typeof import.meta !== 'undefined' &&
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_URL
    ? (import.meta as unknown as { env: Record<string, string> }).env.VITE_API_URL
    : 'http://localhost:8000'

// Keep manually configured API URLs from producing paths such as
// `//chat/stream` when callers append an absolute API path.
const baseURL = configuredBaseURL.replace(/\/+$/, '')

export const AUTH_REQUIRED_EVENT = 'mentrex:auth-required'

export function notifyAuthenticationRequired(): void {
  window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT))
}

const api = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
  // 2-minute timeout — generous for PDF indexing
  timeout: 120_000,
  // Authentication is carried only by the backend's HttpOnly session cookie.
  withCredentials: true,
})

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const requestPath = error.config?.url ?? ''
      if (!requestPath.startsWith('/auth/')) {
        notifyAuthenticationRequired()
      }
    }
    return Promise.reject(error)
  },
)

export default api
