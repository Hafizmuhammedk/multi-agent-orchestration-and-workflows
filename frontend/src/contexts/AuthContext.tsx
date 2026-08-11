import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export interface UserProfile {
  name: string
  email: string
  avatar: string
  provider: 'email' | 'google'
}

interface AuthState {
  user: UserProfile | null
  isAuthenticated: boolean
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>
  loginWithGoogle: () => Promise<void>
  logout: () => void
  updateProfile: (data: Partial<Pick<UserProfile, 'name' | 'email'>>) => void
}

const AUTH_STORAGE_KEY = 'ai-assistant-auth-user'

function generateInitialsAvatar(name: string): string {
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
  // Return a data URL for a generated avatar with initials
  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 96
  const ctx = canvas.getContext('2d')!
  const colors = ['#C9A84C', '#a99583', '#63d28a', '#f2c45e', '#7c9ef5']
  const colorIndex = name.charCodeAt(0) % colors.length
  ctx.fillStyle = '#131d30'
  ctx.fillRect(0, 0, 96, 96)
  ctx.fillStyle = colors[colorIndex]
  ctx.font = 'bold 36px Inter, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(initials, 48, 48)
  return canvas.toDataURL()
}

function loadStoredUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as UserProfile) : null
  } catch {
    return null
  }
}

function saveUser(user: UserProfile) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user))
}

function clearUser() {
  localStorage.removeItem(AUTH_STORAGE_KEY)
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(loadStoredUser)

  // Keep localStorage in sync when user changes
  useEffect(() => {
    if (user) saveUser(user)
    else clearUser()
  }, [user])

  const login = useCallback(async (email: string, _password: string): Promise<void> => {
    // Simulated login — any valid-looking email/password combo works
    await new Promise((resolve) => setTimeout(resolve, 800))
    const namePart = email.split('@')[0]
    const name = namePart
      .replace(/[._-]/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
    const profile: UserProfile = {
      name,
      email,
      avatar: generateInitialsAvatar(name),
      provider: 'email',
    }
    setUser(profile)
  }, [])

  const loginWithGoogle = useCallback(async (): Promise<void> => {
    // Simulated Google login — creates a mock Google user
    await new Promise((resolve) => setTimeout(resolve, 600))
    const profile: UserProfile = {
      name: 'Google User',
      email: 'user@gmail.com',
      avatar: generateInitialsAvatar('Google User'),
      provider: 'google',
    }
    setUser(profile)
  }, [])

  const logout = useCallback(() => {
    setUser(null)
  }, [])

  const updateProfile = useCallback((data: Partial<Pick<UserProfile, 'name' | 'email'>>) => {
    setUser((current) => {
      if (!current) return current
      const updated: UserProfile = {
        ...current,
        ...data,
        avatar: data.name ? generateInitialsAvatar(data.name) : current.avatar,
      }
      return updated
    })
  }, [])

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, login, loginWithGoogle, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
