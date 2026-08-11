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

export default axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
  // 2-minute timeout — generous for PDF indexing
  timeout: 120_000,
  // Don't send cookies so the preflight is simpler
  withCredentials: false,
})
