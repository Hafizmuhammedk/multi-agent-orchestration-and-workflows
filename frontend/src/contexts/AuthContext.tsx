import axios from 'axios'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import {
  getMeApi,
  googleLoginApi,
  loginApi,
  logoutApi,
  registerApi,
  type AuthResponseUser,
} from '../services/authApi'
import { AUTH_REQUIRED_EVENT } from '../services/axios'
import {
  beginGoogleLogin,
  clearGoogleLogin,
  getPendingGoogleAccessToken,
  getSupabaseSession,
  hasPendingGoogleLogin,
  signOutSupabase,
  subscribeToSupabaseAuthChanges,
} from '../services/supabaseAuth'

export interface UserProfile {
  id: string
  name: string
  email: string
  avatar: string
  provider: 'email' | 'google'
}

interface AuthState {
  user: UserProfile | null
  isAuthenticated: boolean
  isLoading: boolean
  authError: string | null
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string) => Promise<void>
  loginWithGoogle: () => Promise<void>
  logout: () => Promise<void>
  clearAuthError: () => void
  updateProfile: (data: Partial<Pick<UserProfile, 'name'>>) => void
}

const AUTH_STORAGE_KEY = 'ai-assistant-auth-user'

function generateInitialsAvatar(name: string): string {
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 96
  const context = canvas.getContext('2d')
  if (!context) return ''
  const colors = ['#C9A84C', '#a99583', '#63d28a', '#f2c45e', '#7c9ef5']
  const colorIndex = name.charCodeAt(0) % colors.length
  context.fillStyle = '#131d30'
  context.fillRect(0, 0, 96, 96)
  context.fillStyle = colors[colorIndex]
  context.font = 'bold 36px Inter, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(initials, 48, 48)
  return canvas.toDataURL()
}

function readStoredProfile(): UserProfile | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    const profile = JSON.parse(raw) as Partial<UserProfile>
    if (
      typeof profile.id !== 'string' ||
      typeof profile.name !== 'string' ||
      typeof profile.email !== 'string' ||
      typeof profile.avatar !== 'string' ||
      (profile.provider !== 'email' && profile.provider !== 'google')
    ) {
      return null
    }
    return profile as UserProfile
  } catch {
    return null
  }
}

function profileFromServer(
  account: AuthResponseUser,
  provider?: UserProfile['provider'],
): UserProfile {
  const stored = readStoredProfile()
  if (stored?.id === account.id && stored.email === account.email) {
    return { ...stored, provider: provider ?? stored.provider }
  }
  const name = account.email
    .split('@')[0]
    .replace(/[._-]/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
  return {
    id: account.id,
    name,
    email: account.email,
    avatar: generateInitialsAvatar(name),
    provider: provider ?? 'email',
  }
}

function authErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ detail?: string | Array<{ msg?: string }> }>(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && typeof detail[0]?.msg === 'string') {
      return detail[0].msg
    }
  }
  return error instanceof Error && error.message ? error.message : fallback
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  // Render the last verified profile while the HttpOnly cookie is being
  // checked. The backend remains authoritative and clears it on a real 401.
  const [user, setUser] = useState<UserProfile | null>(() => readStoredProfile())
  const [isLoading, setIsLoading] = useState(true)
  const [authError, setAuthError] = useState<string | null>(null)
  const initializationStarted = useRef(false)

  useEffect(() => {
    if (isLoading) return
    if (user) localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user))
    else localStorage.removeItem(AUTH_STORAGE_KEY)
  }, [isLoading, user])

  useEffect(() => {
    if (initializationStarted.current) return
    initializationStarted.current = true

    const initialize = async () => {
      try {
        // Restore Supabase's persisted browser session before checking the
        // backend's HttpOnly session cookie. Email sessions continue to use
        // the backend cookie as their source of truth.
        await getSupabaseSession()
        if (hasPendingGoogleLogin()) {
          const accessToken = await getPendingGoogleAccessToken()
          if (!accessToken) throw new Error('Google sign-in could not be completed.')
          const account = await googleLoginApi(accessToken)
          await clearGoogleLogin()
          setUser(profileFromServer(account, 'google'))
        } else {
          const account = await getMeApi()
          setUser(account ? profileFromServer(account) : null)
        }
      } catch {
        const cachedProfile = readStoredProfile()
        if (hasPendingGoogleLogin()) {
          await clearGoogleLogin()
          setUser(null)
          setAuthError('Google sign-in could not be completed. Please try again.')
        } else if (cachedProfile) {
          // Keep the existing signed-in UI during a transient refresh failure.
          // A later authenticated request will still dispatch the 401 handler
          // if the backend session has actually expired.
          setUser(cachedProfile)
        } else {
          setUser(null)
          setAuthError('Unable to restore your session. Please try again.')
        }
      } finally {
        setIsLoading(false)
      }
    }

    void initialize()
  }, [])

  useEffect(() => {
    let unsubscribe: () => void = () => {}
    void subscribeToSupabaseAuthChanges(() => {
      // The backend cookie is authoritative. Auth changes are observed to
      // keep Supabase's token lifecycle alive, but never clear UI auth state
      // during refreshes, redirects, or initial session restoration.
    }).then((cleanup) => {
      unsubscribe = cleanup
    })
    return () => unsubscribe()
  }, [])

  useEffect(() => {
    const requireAuthentication = () => {
      setUser(null)
      setAuthError('Your session expired. Please sign in again.')
      setIsLoading(false)
    }
    window.addEventListener(AUTH_REQUIRED_EVENT, requireAuthentication)
    return () => window.removeEventListener(AUTH_REQUIRED_EVENT, requireAuthentication)
  }, [])

  const login = useCallback(async (email: string, password: string): Promise<void> => {
    setAuthError(null)
    try {
      const account = await loginApi(email, password)
      setUser(profileFromServer(account, 'email'))
    } catch (error) {
      throw new Error(authErrorMessage(error, 'Login failed. Please try again.'), {
        cause: error,
      })
    }
  }, [])

  const register = useCallback(async (email: string, password: string): Promise<void> => {
    setAuthError(null)
    try {
      const account = await registerApi(email, password)
      setUser(profileFromServer(account, 'email'))
    } catch (error) {
      const message = authErrorMessage(error, 'Registration failed. Please try again.')
      throw new Error(
        message.includes('at least 12 characters')
          ? 'Password must be at least 12 characters long.'
          : message,
        { cause: error },
      )
    }
  }, [])

  const loginWithGoogle = useCallback(async (): Promise<void> => {
    setAuthError(null)
    await beginGoogleLogin()
  }, [])

  const logout = useCallback(async (): Promise<void> => {
    setAuthError(null)
    await Promise.allSettled([logoutApi(), signOutSupabase(), clearGoogleLogin()])
    setUser(null)
  }, [])

  const clearAuthError = useCallback(() => setAuthError(null), [])

  const updateProfile = useCallback((data: Partial<Pick<UserProfile, 'name'>>) => {
    setUser((current) => {
      if (!current) return current
      const name = data.name?.trim() || current.name
      return {
        ...current,
        name,
        avatar: name === current.name ? current.avatar : generateInitialsAvatar(name),
      }
    })
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        authError,
        login,
        register,
        loginWithGoogle,
        logout,
        clearAuthError,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// Kept beside the provider so every auth consumer shares this single context.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
