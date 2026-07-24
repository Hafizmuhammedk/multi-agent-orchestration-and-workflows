import { AnimatePresence, motion } from 'framer-motion'
import { Activity } from 'lucide-react'
import type { AgentActivity } from '../../types/agent'

interface ActivityTimelineProps {
  activities: AgentActivity[]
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
          Activity will appear when you send a message.
        </p>
      ) : (
        <ol className="space-y-1">
          <AnimatePresence initial={false} mode="popLayout">
            {activities.map((activity, index) => (
              <motion.li
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-[58px_10px_1fr] items-center gap-2 py-1.5 text-[11px]"
                exit={{ opacity: 0, height: 0 }}
                initial={{ opacity: 0, y: 6 }}
                key={activity.id}
                layout
              >
                <time className="font-mono text-[10px] text-on-surface-variant/45">
                  {activity.timestamp}
                </time>
                <span
                  aria-hidden="true"
                  className={`size-1.5 rounded-full ${
                    index === activities.length - 1 ? 'bg-primary' : 'bg-outline/40'
                  }`}
                />
                <span className="text-on-surface-variant/80">{activity.message}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      )}
    </section>
  )
}
