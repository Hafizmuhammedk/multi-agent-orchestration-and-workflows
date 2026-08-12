import { type FormEvent, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { AIBrainIcon } from '../components/icons/AIBrainIcon'

/* ── Google icon SVG ──────────────────────────────────────────────── */
function GoogleIcon() {
  return (
    <svg height="18" viewBox="0 0 48 48" width="18" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M44.5 20H24v8.5h11.8C34.7 33.9 30.1 37 24 37c-7.2 0-13-5.8-13-13s5.8-13 13-13c3.1 0 5.9 1.1 8.1 2.9l6.4-6.4C34.6 5.1 29.6 3 24 3 12.4 3 3 12.4 3 24s9.4 21 21 21c10.5 0 20-7.7 20-21 0-1.3-.2-2.7-.5-4z"
        fill="#FFC107"
      />
      <path
        d="M6.3 14.7l7 5.1C15.2 16.5 19.3 14 24 14c3.1 0 5.9 1.1 8.1 2.9l6.4-6.4C34.6 5.1 29.6 3 24 3c-7.7 0-14.3 4.6-17.7 11.7z"
        fill="#FF3D00"
      />
      <path
        d="M24 45c5.5 0 10.5-1.8 14.4-4.9l-6.7-5.5C29.8 36.4 27 37 24 37c-6.1 0-10.7-3.1-11.8-8.5l-6.9 5.3C8.1 41 15.5 45 24 45z"
        fill="#4CAF50"
      />
      <path
        d="M44.5 20H24v8.5h11.8c-.9 2.6-2.6 4.8-4.8 6.3l6.7 5.5C41.8 36.6 45 31 45 24c0-1.3-.2-2.7-.5-4z"
        fill="#1976D2"
      />
    </svg>
  )
}

/* ── Eye / EyeOff icons ───────────────────────────────────────────── */
function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg fill="none" height="18" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width="18">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg fill="none" height="18" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width="18">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" x2="23" y1="1" y2="23" />
    </svg>
  )
}

interface SignUpPageProps {
  onSwitchToLogin?: () => void
}

export function SignUpPage({ onSwitchToLogin }: SignUpPageProps) {
  const { authError, clearAuthError, register, loginWithGoogle } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isGoogleLoading, setIsGoogleLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mounted] = useState(true)

  const validateEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
  const displayedError = error ?? authError

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    clearAuthError()
    setError(null)
    if (!validateEmail(email)) {
      setError('Please enter a valid email address.')
      return
    }
    if (password.length < 12) {
      setError('Password must be at least 12 characters.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setIsLoading(true)
    try {
      await register(email, password)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Registration failed. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleGoogle = async () => {
    clearAuthError()
    setError(null)
    setIsGoogleLoading(true)
    try {
      await loginWithGoogle()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Google sign up failed. Please try again.')
    } finally {
      setIsGoogleLoading(false)
    }
  }

  return (
    <div
      className={`auth-page ${mounted ? 'login-page-enter' : ''}`}
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#070c18',
        backgroundImage:
          'radial-gradient(ellipse 55% 55% at 50% 40%, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.03) 40%, transparent 70%)',
        position: 'relative',
        padding: 'max(1.5rem, env(safe-area-inset-top)) max(1.25rem, env(safe-area-inset-right)) max(1.5rem, env(safe-area-inset-bottom)) max(1.25rem, env(safe-area-inset-left))',
      }}
    >
      {/* Ambient glow blob */}
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -60%)',
          width: 340,
          height: 340,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,255,255,0.15) 0%, rgba(255,255,255,0.04) 50%, transparent 70%)',
          filter: 'blur(40px)',
          pointerEvents: 'none',
        }}
      />

      {/* Dot grid overlay */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'radial-gradient(circle, rgba(255,255,255,0.04) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
          pointerEvents: 'none',
        }}
      />

      {/* SignUp card */}
      <div
        className="auth-card"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 420,
          borderRadius: '1.5rem',
          background: 'rgba(11,17,32,0.92)',
          border: '1px solid rgba(255,255,255,0.18)',
          boxShadow:
            '0 0 0 1px rgba(255,255,255,0.04) inset, 0 24px 64px rgba(0,0,0,0.6), 0 0 40px rgba(255,255,255,0.08)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          padding: '2.25rem 2rem 2rem',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1.25rem',
        }}
      >
        {/* Logo */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.875rem',
          }}
        >
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: '50%',
              background: 'linear-gradient(145deg, #1a2740 0%, #0d1828 100%)',
              border: '2px solid rgba(255,255,255,0.4)',
              boxShadow:
                '0 0 0 6px rgba(255,255,255,0.1), 0 0 24px rgba(255,255,255,0.25), 0 8px 32px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              animation: 'login-logo-pulse 3s ease-in-out infinite',
            }}
          >
            <AIBrainIcon size={34} style={{ color: '#ffffff' }} />
          </div>

          <div style={{ textAlign: 'center' }}>
            <h1
              style={{
                fontFamily: '"Plus Jakarta Sans", sans-serif',
                fontSize: '1.5rem',
                fontWeight: 700,
                letterSpacing: '-0.025em',
                color: '#eae8e0',
                margin: 0,
              }}
            >
              Create Account
            </h1>
            <p
              style={{
                fontSize: '0.8125rem',
                color: '#6b7a99',
                margin: '0.3rem 0 0',
              }}
            >
              Sign up to get started with Mentrex AI Chat
            </p>
          </div>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
        >
          {/* Email */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label
              htmlFor="signup-email"
              style={{ fontSize: '0.75rem', fontWeight: 600, color: '#8b96b0', letterSpacing: '0.04em' }}
            >
              Email address*
            </label>
            <input
              autoComplete="email"
              id="signup-email"
              onChange={(e) => { setEmail(e.target.value); setError(null) }}
              placeholder="example@gmail.com"
              required
              type="email"
              value={email}
              style={{
                width: '100%',
                padding: '0.75rem 1rem',
                borderRadius: '0.75rem',
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.1)',
                color: '#e8e6df',
                fontSize: '0.9rem',
                outline: 'none',
                transition: 'border-color 0.2s, box-shadow 0.2s',
                boxSizing: 'border-box',
              }}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = 'rgba(255,255,255,0.5)'
                e.currentTarget.style.boxShadow = '0 0 0 3px rgba(255,255,255,0.12)'
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'
                e.currentTarget.style.boxShadow = 'none'
              }}
            />
          </div>

          {/* Password */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label
              htmlFor="signup-password"
              style={{ fontSize: '0.75rem', fontWeight: 600, color: '#8b96b0', letterSpacing: '0.04em' }}
            >
              Password*
            </label>
            <div style={{ position: 'relative' }}>
              <input
                autoComplete="new-password"
                id="signup-password"
                onChange={(e) => { setPassword(e.target.value); setError(null) }}
                placeholder="••••••••••••"
                required
                type={showPassword ? 'text' : 'password'}
                value={password}
                style={{
                  width: '100%',
                  padding: '0.75rem 2.75rem 0.75rem 1rem',
                  borderRadius: '0.75rem',
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: '#e8e6df',
                  fontSize: '0.9rem',
                  outline: 'none',
                  transition: 'border-color 0.2s, box-shadow 0.2s',
                  boxSizing: 'border-box',
                }}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(255,255,255,0.5)'
                  e.currentTarget.style.boxShadow = '0 0 0 3px rgba(255,255,255,0.12)'
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'
                  e.currentTarget.style.boxShadow = 'none'
                }}
              />
              <button
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                type="button"
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: '#6b7a99',
                  cursor: 'pointer',
                  padding: '0.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <EyeIcon open={showPassword} />
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label
              htmlFor="signup-confirm-password"
              style={{ fontSize: '0.75rem', fontWeight: 600, color: '#8b96b0', letterSpacing: '0.04em' }}
            >
              Confirm Password*
            </label>
            <div style={{ position: 'relative' }}>
              <input
                autoComplete="new-password"
                id="signup-confirm-password"
                onChange={(e) => { setConfirmPassword(e.target.value); setError(null) }}
                placeholder="••••••••••••"
                required
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                style={{
                  width: '100%',
                  padding: '0.75rem 2.75rem 0.75rem 1rem',
                  borderRadius: '0.75rem',
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: '#e8e6df',
                  fontSize: '0.9rem',
                  outline: 'none',
                  transition: 'border-color 0.2s, box-shadow 0.2s',
                  boxSizing: 'border-box',
                }}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(255,255,255,0.5)'
                  e.currentTarget.style.boxShadow = '0 0 0 3px rgba(255,255,255,0.12)'
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'
                  e.currentTarget.style.boxShadow = 'none'
                }}
              />
              <button
                aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowConfirmPassword((v) => !v)}
                type="button"
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: '#6b7a99',
                  cursor: 'pointer',
                  padding: '0.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <EyeIcon open={showConfirmPassword} />
              </button>
            </div>
          </div>

          {/* Error */}
          {displayedError && (
            <p
              style={{
                fontSize: '0.8125rem',
                color: '#ef4444',
                margin: 0,
                padding: '0.5rem 0.75rem',
                background: 'rgba(239,68,68,0.08)',
                borderRadius: '0.5rem',
                border: '1px solid rgba(239,68,68,0.2)',
              }}
            >
              {displayedError}
            </p>
          )}

          {/* Sign up button */}
          <button
            disabled={isLoading}
            id="signup-submit-btn"
            type="submit"
            style={{
              width: '100%',
              padding: '0.875rem',
              borderRadius: '0.75rem',
              background: isLoading
                ? 'rgba(255,255,255,0.5)'
                : 'linear-gradient(135deg, #ffffff 0%, #e2e8f0 100%)',
              border: 'none',
              color: '#0a0f1a',
              fontSize: '0.9375rem',
              fontWeight: 700,
              cursor: isLoading ? 'not-allowed' : 'pointer',
              letterSpacing: '0.02em',
              boxShadow: isLoading ? 'none' : '0 4px 20px rgba(255,255,255,0.3), 0 0 40px rgba(255,255,255,0.15)',
              transition: 'all 0.2s',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              marginTop: '0.25rem',
            }}
            onMouseEnter={(e) => {
              if (!isLoading) {
                e.currentTarget.style.transform = 'translateY(-1px)'
                e.currentTarget.style.boxShadow = '0 6px 28px rgba(255,255,255,0.45), 0 0 50px rgba(255,255,255,0.2)'
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = ''
              e.currentTarget.style.boxShadow = '0 4px 20px rgba(255,255,255,0.3), 0 0 40px rgba(255,255,255,0.15)'
            }}
          >
            {isLoading ? (
              <>
                <span
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: '50%',
                    border: '2px solid rgba(10,15,26,0.3)',
                    borderTopColor: '#0a0f1a',
                    animation: 'login-spin 0.7s linear infinite',
                    display: 'inline-block',
                  }}
                />
                Creating Account…
              </>
            ) : (
              'Create Account →'
            )}
          </button>
        </form>

        {/* Divider */}
        <div
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.08)' }} />
          <span style={{ fontSize: '0.75rem', color: '#4a5568', letterSpacing: '0.05em' }}>
            Or continue with
          </span>
          <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.08)' }} />
        </div>

        {/* Google button */}
        <button
          disabled={isGoogleLoading}
          id="signup-google-btn"
          onClick={handleGoogle}
          type="button"
          style={{
            width: '100%',
            padding: '0.8rem',
            borderRadius: '0.75rem',
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.1)',
            color: '#e8e6df',
            fontSize: '0.9rem',
            fontWeight: 600,
            cursor: isGoogleLoading ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.625rem',
            transition: 'all 0.2s',
            opacity: isGoogleLoading ? 0.6 : 1,
          }}
          onMouseEnter={(e) => {
            if (!isGoogleLoading) {
              e.currentTarget.style.background = 'rgba(255,255,255,0.08)'
              e.currentTarget.style.borderColor = 'rgba(255,255,255,0.18)'
            }
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.04)'
            e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'
          }}
        >
          {isGoogleLoading ? (
            <span
              style={{
                width: 16,
                height: 16,
                borderRadius: '50%',
                border: '2px solid rgba(255,255,255,0.2)',
                borderTopColor: '#fff',
                animation: 'login-spin 0.7s linear infinite',
                display: 'inline-block',
              }}
            />
          ) : (
            <GoogleIcon />
          )}
          {isGoogleLoading ? 'Connecting…' : 'Google'}
        </button>

        {/* Footer */}
        <p style={{ fontSize: '0.8rem', color: '#4a5568', margin: 0 }}>
          Already have an account?{' '}
          <span
            style={{ color: '#ffffff', cursor: 'pointer', fontWeight: 600 }}
            onClick={onSwitchToLogin}
          >
            Sign in
          </span>
        </p>
      </div>
    </div>
  )
}
