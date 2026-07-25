interface UsageCardProps {
  used: number
  limit: number
}

export function UsageCard({ used, limit }: UsageCardProps) {
  const percentage = Math.min(100, Math.round((used / limit) * 100))

  return (
    <section
      className="rounded-xl p-4"
      style={{
        background: 'var(--bg-container)',
        border: '1px solid var(--border-default)',
      }}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2
          className="text-xs font-semibold uppercase tracking-[0.08em]"
          style={{ color: 'var(--text-primary)' }}
        >
          Usage
        </h2>
        <span
          className="text-[10px]"
          style={{ color: 'var(--text-muted)' }}
        >
          {used}/{limit}
        </span>
      </div>

      {/* Progress bar */}
      <div
        className="h-1.5 w-full overflow-hidden rounded-full"
        style={{ background: 'var(--bg-highest)' }}
      >
        <div
          className="h-full rounded-full transition-[width] duration-700 ease-out"
          style={{
            width: `${percentage}%`,
            background: 'linear-gradient(90deg, var(--gold-dim), var(--gold-main), var(--gold-bright))',
            boxShadow: '0 0 8px rgba(201,168,76,0.4)',
          }}
        />
      </div>

      <p
        className="mt-2 text-[10px]"
        style={{ color: 'var(--text-muted)' }}
      >
        Messages used this month
      </p>
      <button
        className="mt-3 w-full rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-200"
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
        Upgrade to Pro
      </button>
    </section>
  )
}
