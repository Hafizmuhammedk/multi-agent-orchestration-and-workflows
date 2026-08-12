import { Zap } from 'lucide-react'

interface UsageCardProps {
  tokensRemaining: number
  maxTokens: number
  tokensUsed?: number
  isDepleting?: boolean
  resetCountdown?: string
  onUpgrade?: () => void
}

export function UsageCard({
  tokensRemaining,
  maxTokens,
  tokensUsed,
  isDepleting = false,
  resetCountdown,
  onUpgrade,
}: UsageCardProps) {
  const remainingPercentage = Math.min(
    100,
    Math.max(0, Math.round((tokensRemaining / maxTokens) * 100)),
  )

  const calculatedUsed =
    typeof tokensUsed === 'number' ? tokensUsed : maxTokens - tokensRemaining

  // Dynamic status color based on remaining percentage
  const getProgressGradient = () => {
    if (remainingPercentage > 40) {
      return 'linear-gradient(90deg, #10b981 0%, var(--gold-main) 50%, var(--gold-bright) 100%)'
    }
    if (remainingPercentage > 15) {
      return 'linear-gradient(90deg, #f59e0b 0%, #d97706 100%)'
    }
    return 'linear-gradient(90deg, #ef4444 0%, #b91c1c 100%)'
  }

  const getGlowColor = () => {
    if (remainingPercentage > 40) return 'rgba(201,168,76,0.4)'
    if (remainingPercentage > 15) return 'rgba(245,158,11,0.4)'
    return 'rgba(239,68,68,0.5)'
  }

  return (
    <section
      className={`relative overflow-hidden rounded-xl p-3.5 transition-all duration-300 ${isDepleting ? 'ring-1 ring-amber-500/40 shadow-lg' : ''
        }`}
      style={{
        background: 'var(--bg-container)',
        border: '1px solid var(--border-default)',
        boxShadow: isDepleting ? '0 0 16px rgba(201,168,76,0.2)' : undefined,
      }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Zap
            className={`size-3.5 shrink-0 transition-transform duration-300 ${isDepleting ? 'scale-110 animate-pulse text-amber-400' : ''
              }`}
            style={{ color: isDepleting ? '#f59e0b' : 'var(--brand-icon)' }}
          />
          <h2
            className="truncate text-xs font-semibold uppercase tracking-[0.08em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Token Usage
          </h2>
        </div>
        <span
          className="shrink-0 font-mono text-[11px] font-bold"
          style={{
            color: remainingPercentage < 15 ? 'var(--color-danger)' : 'var(--text-primary)',
          }}
        >
          {tokensRemaining.toLocaleString()} / {maxTokens.toLocaleString()}
        </span>
      </div>

      {/* Smooth Depletion Progress Bar */}
      <div
        className="relative h-2 w-full overflow-hidden rounded-full transition-all duration-300"
        style={{ background: 'var(--bg-highest)' }}
      >
        <div
          className="h-full rounded-full transition-[width] duration-500 ease-out"
          style={{
            width: `${remainingPercentage}%`,
            background: getProgressGradient(),
            boxShadow: `0 0 10px ${getGlowColor()}`,
          }}
        />
      </div>

      {/* Subtext and Counter Labels */}
      <div className="mt-2.5 flex flex-col gap-1 text-[10px]">
        <div className="flex items-center justify-between">
          <span style={{ color: 'var(--text-muted)' }}>
            {isDepleting ? (
              <span className="flex items-center gap-1 font-medium text-amber-400 animate-pulse">
                ● Live Depleting...
              </span>
            ) : resetCountdown ? (
              `Resets in ${resetCountdown}`
            ) : (
              'Resets every 12 hrs (00:00 & 12:00)'
            )}
          </span>
          <span className="font-mono text-[10px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Tokens used: {calculatedUsed.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Upgrade Plan Button */}
      <button
        className="mt-3 w-full rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-200"
        onClick={onUpgrade}
        style={{
          background: 'var(--accent-bg)',
          border: '1px solid var(--border-default)',
          color: 'var(--accent-bright)',
        }}
        onMouseEnter={(e) => {
          const el = e.currentTarget as HTMLElement
          el.style.background = 'var(--accent-bg-hover)'
          el.style.borderColor = 'var(--border-strong)'
        }}
        onMouseLeave={(e) => {
          const el = e.currentTarget as HTMLElement
          el.style.background = 'var(--accent-bg)'
          el.style.borderColor = 'var(--border-default)'
        }}
        type="button"
      >
        Upgrade Plan
      </button>
    </section>
  )
}
