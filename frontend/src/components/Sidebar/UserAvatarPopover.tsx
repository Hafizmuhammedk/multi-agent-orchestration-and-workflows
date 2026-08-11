import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../contexts/AuthContext'

/* ── Icon helpers ─────────────────────────────────────────────────── */
function UserEditIcon() {
  return (
    <svg fill="none" height="15" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width="15">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  )
}

function SignOutIcon() {
  return (
    <svg fill="none" height="15" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width="15">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" x2="9" y1="12" y2="12" />
    </svg>
  )
}

function ChevronUpIcon() {
  return (
    <svg fill="none" height="14" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" viewBox="0 0 24 24" width="14">
      <polyline points="18 15 12 9 6 15" />
    </svg>
  )
}

/* ── Component ────────────────────────────────────────────────────── */
export function UserAvatarPopover() {
  const { user, logout, updateProfile } = useAuth()
  const [isOpen, setIsOpen] = useState(false)
  const [activeSection, setActiveSection] = useState<'profile' | null>(null)
  const [editName, setEditName] = useState(user?.name ?? '')
  const [editEmail, setEditEmail] = useState(user?.email ?? '')
  const containerRef = useRef<HTMLDivElement>(null)

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false)
        setActiveSection(null)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [isOpen])

  // Sync edit fields when user changes
  useEffect(() => {
    setEditName(user?.name ?? '')
    setEditEmail(user?.email ?? '')
  }, [user])

  if (!user) return null

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedName = editName.trim()
    const trimmedEmail = editEmail.trim()
    if (trimmedName) {
      updateProfile({ name: trimmedName, email: trimmedEmail || user.email })
    }
    setActiveSection(null)
    setIsOpen(false)
  }

  const handleSignOut = () => {
    setIsOpen(false)
    setActiveSection(null)
    logout()
  }

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      {/* Popover panel — appears above the trigger */}
      {isOpen && (
        <div
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 8px)',
            left: 0,
            right: 0,
            borderRadius: '0.875rem',
            background: 'var(--bg-container)',
            border: '1px solid var(--border-default)',
            boxShadow: '0 -8px 32px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.04) inset',
            overflow: 'hidden',
            zIndex: 50,
            animation: 'user-popover-up 0.18s cubic-bezier(0.22,1,0.36,1) forwards',
          }}
        >
          {/* Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.625rem',
              padding: '0.75rem',
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <img
              alt="User avatar"
              src={user.avatar}
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                border: '1.5px solid var(--border-default)',
                flexShrink: 0,
                objectFit: 'cover',
              }}
            />
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.name}
              </p>
              <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.email}
              </p>
            </div>
          </div>

          {/* Edit Profile option */}
          <button
            id="user-edit-profile-btn"
            onClick={() => setActiveSection(activeSection === 'profile' ? null : 'profile')}
            type="button"
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.625rem 0.75rem',
              background: activeSection === 'profile' ? 'var(--accent-bg)' : 'transparent',
              border: 'none',
              borderBottom: '1px solid var(--border-subtle)',
              color: activeSection === 'profile' ? 'var(--accent-bright)' : 'var(--text-primary)',
              fontSize: '0.8125rem',
              fontWeight: 500,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background 0.15s, color 0.15s',
            }}
            onMouseEnter={(e) => {
              if (activeSection !== 'profile') {
                e.currentTarget.style.background = 'var(--bg-container-high)'
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = activeSection === 'profile' ? 'var(--accent-bg)' : 'transparent'
            }}
          >
            <UserEditIcon />
            Edit Profile
          </button>

          {/* Edit profile form (expandable) */}
          {activeSection === 'profile' && (
            <form
              onSubmit={handleSaveProfile}
              style={{
                padding: '0.75rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.625rem',
                borderBottom: '1px solid var(--border-subtle)',
                animation: 'user-popover-expand 0.18s ease forwards',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.05em' }}>
                  Name
                </label>
                <input
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Your name"
                  type="text"
                  value={editName}
                  style={{
                    padding: '0.5rem 0.625rem',
                    borderRadius: '0.5rem',
                    background: 'var(--bg-container-low)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                    fontSize: '0.8125rem',
                    outline: 'none',
                    width: '100%',
                    boxSizing: 'border-box',
                    transition: 'border-color 0.15s',
                  }}
                  onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--accent-main)' }}
                  onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--border-default)' }}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <label style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.05em' }}>
                  Email
                </label>
                <input
                  onChange={(e) => setEditEmail(e.target.value)}
                  placeholder="Your email"
                  type="email"
                  value={editEmail}
                  style={{
                    padding: '0.5rem 0.625rem',
                    borderRadius: '0.5rem',
                    background: 'var(--bg-container-low)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                    fontSize: '0.8125rem',
                    outline: 'none',
                    width: '100%',
                    boxSizing: 'border-box',
                    transition: 'border-color 0.15s',
                  }}
                  onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--accent-main)' }}
                  onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--border-default)' }}
                />
              </div>
              <button
                type="submit"
                style={{
                  padding: '0.5rem',
                  borderRadius: '0.5rem',
                  background: 'linear-gradient(135deg, var(--accent-bright), var(--accent-main))',
                  border: 'none',
                  color: 'var(--bg-base)',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'opacity 0.15s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.9' }}
                onMouseLeave={(e) => { e.currentTarget.style.opacity = '1' }}
              >
                Save Changes
              </button>
            </form>
          )}

          {/* Sign Out option */}
          <button
            id="user-sign-out-btn"
            onClick={handleSignOut}
            type="button"
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.625rem 0.75rem',
              background: 'transparent',
              border: 'none',
              color: '#ef4444',
              fontSize: '0.8125rem',
              fontWeight: 500,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background 0.15s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(239,68,68,0.08)' }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
          >
            <SignOutIcon />
            Sign Out
          </button>
        </div>
      )}

      {/* Trigger row */}
      <button
        id="user-avatar-trigger-btn"
        onClick={() => {
          setIsOpen((v) => !v)
          if (isOpen) setActiveSection(null)
        }}
        type="button"
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: '0.625rem',
          padding: '0.5rem 0.5rem',
          borderRadius: '0.75rem',
          background: isOpen ? 'var(--bg-container)' : 'transparent',
          border: '1px solid',
          borderColor: isOpen ? 'var(--border-default)' : 'transparent',
          cursor: 'pointer',
          transition: 'all 0.15s',
          textAlign: 'left',
        }}
        onMouseEnter={(e) => {
          if (!isOpen) {
            e.currentTarget.style.background = 'var(--bg-container-low)'
            e.currentTarget.style.borderColor = 'var(--border-subtle)'
          }
        }}
        onMouseLeave={(e) => {
          if (!isOpen) {
            e.currentTarget.style.background = 'transparent'
            e.currentTarget.style.borderColor = 'transparent'
          }
        }}
      >
        {/* Avatar */}
        <img
          alt="User avatar"
          src={user.avatar}
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            border: '1.5px solid var(--border-default)',
            flexShrink: 0,
            objectFit: 'cover',
          }}
        />

        {/* Name + email */}
        <div style={{ minWidth: 0, flex: 1 }}>
          <p style={{ margin: 0, fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {user.name}
          </p>
          <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {user.provider === 'google' ? '🔵 Google' : user.email}
          </p>
        </div>

        {/* Chevron */}
        <span
          style={{
            color: 'var(--text-muted)',
            flexShrink: 0,
            transform: isOpen ? 'rotate(0deg)' : 'rotate(180deg)',
            transition: 'transform 0.2s',
          }}
        >
          <ChevronUpIcon />
        </span>
      </button>
    </div>
  )
}
