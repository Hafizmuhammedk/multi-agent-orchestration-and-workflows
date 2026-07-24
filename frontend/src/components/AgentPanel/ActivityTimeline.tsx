import { AnimatePresence, motion } from 'framer-motion'
import { Activity } from 'lucide-react'
import type { AgentActivity } from '../../types/agent'

interface ActivityTimelineProps {
  activities: AgentActivity[]
}

function formatRelativeTime(timestamp: string) {
  const elapsedSeconds = Math.max(
    0,
    Math.round((Date.now() - new Date(timestamp).getTime()) / 1000),
  )

  if (elapsedSeconds < 60) return 'Just now'
  const elapsedMinutes = Math.floor(elapsedSeconds / 60)
  if (elapsedMinutes < 60) return `${elapsedMinutes} min ago`
  const elapsedHours = Math.floor(elapsedMinutes / 60)
  if (elapsedHours < 24) return `${elapsedHours} hr ago`
  if (elapsedHours < 48) return 'Yesterday'
  return `${Math.floor(elapsedHours / 24)} days ago`
}

export function ActivityTimeline({ activities }: ActivityTimelineProps) {
  return (
    <section className="mt-6 border-t border-outline-variant/35 pt-5">
      <div className="mb-3 flex items-center gap-2">
        <Activity aria-hidden="true" className="size-3.5 text-primary" />
        <h3 className="font-heading text-xs font-bold uppercase tracking-[0.14em] text-on-surface-variant">
          Live activity
        </h3>
      </div>

      {activities.length === 0 ? (
        <p className="rounded-xl border border-dashed border-outline-variant/35 px-3 py-4 text-center text-xs text-on-surface-variant/50">
          Recent specialist responses will appear here.
        </p>
      ) : (
        <ol className="space-y-1">
          <AnimatePresence initial={false} mode="popLayout">
            {[...activities].reverse().map((activity, index) => (
              <motion.li
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-[1fr_auto] items-center gap-3 py-2 text-[11px]"
                exit={{ opacity: 0, height: 0 }}
                initial={{ opacity: 0, y: 6 }}
                key={activity.id}
                layout
              >
                <span className="flex items-center gap-2 text-on-surface-variant/80">
                  <span
                    aria-hidden="true"
                    className={`size-1.5 rounded-full ${
                      index === 0 ? 'bg-success' : 'bg-outline/40'
                    }`}
                  />
                  {activity.message}
                </span>
                <time className="text-[10px] text-on-surface-variant/50">
                  {formatRelativeTime(activity.timestamp)}
                </time>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      )}
    </section>
  )
}
