interface AIBrainIconProps {
  className?: string
  size?: number
  style?: React.CSSProperties
}

/**
 * Custom AI Brain / Neural-network icon.
 * Replaces the generic <Sparkles> icon in all branded locations.
 * Draws a stylised brain-circuit motif with radial nodes and connecting paths.
 */
export function AIBrainIcon({ className = '', size = 24, style }: AIBrainIconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      height={size}
      style={style}
      viewBox="0 0 24 24"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Central core */}
      <circle cx="12" cy="12" r="2.5" fill="currentColor" opacity="0.95" />

      {/* Inner ring paths */}
      <circle cx="12" cy="12" r="5" stroke="currentColor" strokeOpacity="0.45" strokeWidth="0.75" fill="none" />

      {/* Outer ring paths */}
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeOpacity="0.2" strokeWidth="0.6" fill="none" />

      {/* Node spokes — 6 directions */}
      {/* Top */}
      <line x1="12" y1="9.5" x2="12" y2="4" stroke="currentColor" strokeWidth="1" strokeOpacity="0.6" strokeLinecap="round" />
      <circle cx="12" cy="3.5" r="1.2" fill="currentColor" opacity="0.7" />

      {/* Top-right */}
      <line x1="13.9" y1="10.5" x2="17.2" y2="6.2" stroke="currentColor" strokeWidth="1" strokeOpacity="0.55" strokeLinecap="round" />
      <circle cx="17.8" cy="5.6" r="1.1" fill="currentColor" opacity="0.6" />

      {/* Bottom-right */}
      <line x1="14.2" y1="13.2" x2="18" y2="17" stroke="currentColor" strokeWidth="1" strokeOpacity="0.5" strokeLinecap="round" />
      <circle cx="18.5" cy="17.6" r="1.1" fill="currentColor" opacity="0.55" />

      {/* Bottom */}
      <line x1="12" y1="14.5" x2="12" y2="20" stroke="currentColor" strokeWidth="1" strokeOpacity="0.5" strokeLinecap="round" />
      <circle cx="12" cy="20.5" r="1.1" fill="currentColor" opacity="0.55" />

      {/* Bottom-left */}
      <line x1="9.8" y1="13.2" x2="6" y2="17" stroke="currentColor" strokeWidth="1" strokeOpacity="0.45" strokeLinecap="round" />
      <circle cx="5.5" cy="17.6" r="1.1" fill="currentColor" opacity="0.5" />

      {/* Top-left */}
      <line x1="10.1" y1="10.5" x2="6.8" y2="6.2" stroke="currentColor" strokeWidth="1" strokeOpacity="0.5" strokeLinecap="round" />
      <circle cx="6.2" cy="5.6" r="1.1" fill="currentColor" opacity="0.55" />

      {/* Cross connector (horizontal) */}
      <line x1="6.5" y1="12" x2="9.5" y2="12" stroke="currentColor" strokeWidth="0.75" strokeOpacity="0.4" strokeLinecap="round" />
      <line x1="14.5" y1="12" x2="17.5" y2="12" stroke="currentColor" strokeWidth="0.75" strokeOpacity="0.4" strokeLinecap="round" />
      <circle cx="5.5" cy="12" r="0.9" fill="currentColor" opacity="0.4" />
      <circle cx="18.5" cy="12" r="0.9" fill="currentColor" opacity="0.4" />
    </svg>
  )
}
