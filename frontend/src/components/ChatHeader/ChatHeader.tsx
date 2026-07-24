import { PanelLeftOpen, Sparkles, UsersRound } from 'lucide-react'

export type SpecialistStatus =
  | 'online'
  | 'connecting'
  | 'offline'
  | 'analyzing'
  | 'thinking'
  | 'responding'
  | 'completed'

export interface CurrentSpecialist {
  name: string
  role: string
}

export interface ChatHeaderProps {
  specialist: CurrentSpecialist
  status?: SpecialistStatus
  onOpenSidebar?: () => void
  onOpenAgentPanel?: () => void
}

const statusDetails: Record<
  SpecialistStatus,
  { label: string; dotClassName: string; textClassName: string }
> = {
  online: {
    label: 'Online',
    dotClassName: 'bg-emerald-400',
    textClassName: 'text-emerald-300',
  },
  connecting: {
    label: 'Connecting',
    dotClassName: 'bg-amber-400 animate-pulse',
    textClassName: 'text-amber-300',
  },
  offline: {
    label: 'Offline',
    dotClassName: 'bg-on-surface-variant/50',
    textClassName: 'text-on-surface-variant',
  },
  analyzing: {
    label: 'Analyzing',
    dotClassName: 'bg-violet-400 animate-pulse',
    textClassName: 'text-violet-300',
  },
  thinking: {
    label: 'Thinking',
    dotClassName: 'bg-amber-400 animate-pulse',
    textClassName: 'text-amber-300',
  },
  responding: {
    label: 'Responding',
    dotClassName: 'bg-sky-400 animate-pulse',
    textClassName: 'text-sky-300',
  },
  completed: {
    label: 'Completed',
    dotClassName: 'bg-emerald-400',
    textClassName: 'text-emerald-300',
  },
}

export function ChatHeader({
  specialist,
  status = 'online',
  onOpenSidebar,
  onOpenAgentPanel,
}: ChatHeaderProps) {
  const currentStatus = statusDetails[status]

  return (
    <header className="flex h-full min-w-0 items-center gap-3 border-b border-outline-variant bg-background/80 px-3 backdrop-blur-md sm:px-4 md:px-6">
      {onOpenSidebar ? (
        <button
          aria-label="Open navigation"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-primary md:hidden"
          onClick={onOpenSidebar}
          type="button"
        >
          <PanelLeftOpen aria-hidden="true" className="size-5" />
        </button>
      ) : null}

      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="hidden size-9 shrink-0 items-center justify-center rounded-xl bg-primary-container text-on-primary-container sm:flex">
          <Sparkles aria-hidden="true" className="size-4" fill="currentColor" />
        </div>

        <div className="min-w-0">
          <p className="truncate font-heading text-sm font-bold leading-tight text-primary sm:text-base">
            AI Assistant
          </p>
          <div className="flex min-w-0 items-center gap-1.5 text-[11px] leading-tight sm:text-xs">
            <span className="shrink-0 text-on-surface-variant/60">
              Current Specialist
            </span>
            <span aria-hidden="true" className="text-outline-variant">
              ·
            </span>
            <span className="truncate font-semibold text-on-surface">
              {specialist.name}
            </span>
            <span className="hidden truncate text-on-surface-variant/60 lg:inline">
              — {specialist.role}
            </span>
          </div>
        </div>
      </div>

      <div
        aria-label={`Specialist status: ${currentStatus.label}`}
        className={`flex shrink-0 items-center gap-2 rounded-full border border-outline-variant/40 bg-surface-container-low px-2.5 py-1.5 text-xs font-medium ${currentStatus.textClassName}`}
      >
        <span
          aria-hidden="true"
          className={`size-2 rounded-full ${currentStatus.dotClassName}`}
        />
        <span>{currentStatus.label}</span>
      </div>

      {onOpenAgentPanel ? (
        <button
          aria-label="Open live AI specialists"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-primary lg:hidden"
          onClick={onOpenAgentPanel}
          type="button"
        >
          <UsersRound aria-hidden="true" className="size-5" />
        </button>
      ) : null}
    </header>
  )
}
