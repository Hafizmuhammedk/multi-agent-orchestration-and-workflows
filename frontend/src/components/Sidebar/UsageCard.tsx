interface UsageCardProps {
  used: number
  limit: number
}

export function UsageCard({ used, limit }: UsageCardProps) {
  const percentage = Math.min(100, Math.round((used / limit) * 100))

  return (
    <section className="rounded-xl border border-outline-variant/30 bg-surface-container p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-on-surface">
          Usage
        </h2>
        <span className="text-[10px] text-on-surface-variant">
          {used}/{limit}
        </span>
      </div>
      <progress
        aria-label={`${percentage}% of messages used`}
        className="block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-surface-container-highest [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-surface-container-highest [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary"
        max={100}
        value={percentage}
      />
      <p className="mt-2 text-[10px] text-on-surface-variant">
        Messages used this month
      </p>
      <button
        className="mt-3 w-full rounded-lg bg-surface-container-high px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
        type="button"
      >
        Upgrade to Pro
      </button>
    </section>
  )
}
