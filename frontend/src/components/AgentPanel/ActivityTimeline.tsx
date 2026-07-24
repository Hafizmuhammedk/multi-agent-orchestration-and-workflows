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
    <section
      className="mt-6 pt-5"
      style={{ borderTop: '1px solid var(--border-default)' }}
    >
      <div className="mb-3 flex items-center gap-2">
        <Activity
          aria-hidden="true"
          className="size-3.5"
          style={{ color: 'var(--accent-main)' }}
        />
        <h3
          className="font-heading text-xs font-bold uppercase tracking-[0.14em]"
          style={{ color: 'var(--text-muted)' }}
        >
          Live activity
        </h3>
      </div>

      {activities.length === 0 ? (
        <p
          className="rounded-xl px-3 py-4 text-center text-xs"
          style={{
            border: '1px dashed var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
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
                <span
                  className="flex items-center gap-2"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span
                    aria-hidden="true"
                    className={index === 0 ? 'blink-green' : ''}
                    style={{
                      display: 'inline-block',
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: index === 0 ? 'var(--green-bright)' : 'var(--text-muted)',
                      flexShrink: 0,
                    }}
                  />
                  {activity.message}
                </span>
                <time
                  className="text-[10px]"
                  style={{ color: 'var(--text-muted)' }}
                >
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
