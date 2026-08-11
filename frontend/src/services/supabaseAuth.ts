import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { getAuthConfigApi } from './authApi'

const GOOGLE_OAUTH_PENDING_KEY = 'mentrex-google-oauth-pending'

let clientPromise: Promise<SupabaseClient> | null = null

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!clientPromise) {
    clientPromise = getAuthConfigApi().then((config) => {
      if (
        !config.google_enabled ||
        !config.supabase_url ||
        !config.supabase_publishable_key
      ) {
        throw new Error('Google sign-in is not configured.')
      }
      return createClient(config.supabase_url, config.supabase_publishable_key, {
        auth: {
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: 'pkce',
          persistSession: true,
        },
      })
    })
  }
  return clientPromise
}

export function hasPendingGoogleLogin(): boolean {
  return sessionStorage.getItem(GOOGLE_OAUTH_PENDING_KEY) === 'true'
}

export async function beginGoogleLogin(): Promise<void> {
  const client = await getSupabaseClient()
  sessionStorage.setItem(GOOGLE_OAUTH_PENDING_KEY, 'true')
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}${window.location.pathname}`,
    },
  })
  if (error) {
    sessionStorage.removeItem(GOOGLE_OAUTH_PENDING_KEY)
    throw new Error('Google sign-in could not be started.')
  }
}

export async function getPendingGoogleAccessToken(): Promise<string | null> {
  if (!hasPendingGoogleLogin()) return null
  const client = await getSupabaseClient()
  const { data, error } = await client.auth.getSession()
  if (error || !data.session?.access_token) {
    throw new Error('Google sign-in could not be completed.')
  }
  return data.session.access_token
}

export async function clearGoogleLogin(): Promise<void> {
  sessionStorage.removeItem(GOOGLE_OAUTH_PENDING_KEY)
  if (!clientPromise) return
  try {
    const client = await clientPromise
    await client.auth.signOut({ scope: 'local' })
  } catch {
    // The backend session remains authoritative even if local cleanup fails.
  }
}
