import axios from 'axios'
import api from './axios'

export interface AuthResponseUser {
  id: string
  email: string
  created_at: string
}

export interface AuthConfigResponse {
  google_enabled: boolean
  supabase_url: string
  supabase_publishable_key: string
}

export async function getAuthConfigApi(): Promise<AuthConfigResponse> {
  const response = await api.get<AuthConfigResponse>('/auth/config')
  return response.data
}

export async function registerApi(email: string, password: string): Promise<AuthResponseUser> {
  const response = await api.post<AuthResponseUser>(
    '/auth/register',
    { email, password },
    { withCredentials: true }
  )
  return response.data
}

export async function loginApi(email: string, password: string): Promise<AuthResponseUser> {
  const response = await api.post<AuthResponseUser>(
    '/auth/login',
    { email, password },
    { withCredentials: true }
  )
  return response.data
}

export async function googleLoginApi(accessToken: string): Promise<AuthResponseUser> {
  const response = await api.post<AuthResponseUser>(
    '/auth/google',
    { access_token: accessToken },
    { withCredentials: true },
  )
  return response.data
}

export async function logoutApi(): Promise<void> {
  try {
    await api.post('/auth/logout', {}, { withCredentials: true })
  } catch {
    // Ignore logout failures
  }
}

export async function getMeApi(): Promise<AuthResponseUser | null> {
  try {
    const response = await api.get<AuthResponseUser>('/auth/me', { withCredentials: true })
    return response.data
  } catch (error) {
    // A real unauthenticated response ends the session. Network and temporary
    // server failures must not be mistaken for Logout during a page refresh.
    if (axios.isAxiosError(error) && error.response?.status === 401) return null
    throw error
  }
}
