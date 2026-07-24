import { useEffect, useState } from 'react'
import { AIBrainIcon } from '../icons/AIBrainIcon'

interface SplashScreenProps {
  onComplete: () => void
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const [isExiting, setIsExiting] = useState(false)

  useEffect(() => {
    // Begin exit at 1.8s, call onComplete at 2.3s
    const exitTimer = setTimeout(() => setIsExiting(true), 1800)
    const doneTimer = setTimeout(() => onComplete(), 2300)
    return () => {
      clearTimeout(exitTimer)
      clearTimeout(doneTimer)
    }
  }, [onComplete])

  return (
    <div
      aria-hidden="true"
      className={isExiting ? 'splash-fade-out' : ''}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1.5rem',
        background: 'var(--bg-base)',
        backgroundImage:
          'radial-gradient(ellipse 60% 40% at 50% 50%, var(--accent-bg) 0%, transparent 70%)',
      }}
    >
      {/* Ambient glow ring */}
      <div
        style={{
          position: 'absolute',
          width: 200,
          height: 200,
          borderRadius: '50%',
          background: 'radial-gradient(circle, var(--accent-glow) 0%, transparent 70%)',
          filter: 'blur(30px)',
          animation: 'blink-gold 2.5s ease-in-out infinite',
        }}
      />

      {/* Logo container */}
      <div
        className="splash-logo-animate"
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 88,
          height: 88,
          borderRadius: '1.75rem',
          background: 'linear-gradient(145deg, #1e2d4a 0%, #0f1a30 100%)',
          border: '1.5px solid var(--accent-border)',
          boxShadow:
            '0 0 0 6px var(--accent-bg), 0 12px 40px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.07)',
        }}
      >
        <AIBrainIcon
          size={44}
          style={{ color: 'var(--brand-icon)' }}
        />
      </div>

      {/* Text */}
      <div
        className="splash-text-animate"
        style={{ animationDelay: '0.4s', opacity: 0, textAlign: 'center' }}
      >
        <p
          style={{
            fontFamily: '"Plus Jakarta Sans", sans-serif',
            fontSize: '1.75rem',
            fontWeight: 700,
            letterSpacing: '-0.03em',
            background: 'linear-gradient(135deg, var(--accent-bright), var(--accent-main))',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
            margin: 0,
          }}
        >
          AI Assistant
        </p>
        <p
          style={{
            fontFamily: '"Inter", sans-serif',
            fontSize: '0.8125rem',
            color: 'var(--text-secondary)',
            marginTop: '0.3rem',
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
          }}
        >
          Students Course Platform
        </p>
      </div>

      {/* Loading dots */}
      <div
        style={{
          display: 'flex',
          gap: '6px',
          marginTop: '0.5rem',
        }}
      >
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={`dot-${i + 1}`}
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: 'var(--accent-main)',
              opacity: 0.7,
              display: 'block',
            }}
          />
        ))}
      </div>
    </div>
  )
}
