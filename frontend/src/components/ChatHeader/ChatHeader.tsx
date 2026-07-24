import { Sparkles, UsersRound } from 'lucide-react'
import type { Ref } from 'react'
import { SidebarTrigger } from '../Sidebar'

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
  isSidebarOpen?: boolean
  onToggleSidebar?: () => void
  sidebarToggleRef?: Ref<HTMLButtonElement>
  agentPanelControls?: string
  agentPanelToggleRef?: Ref<HTMLButtonElement>
  isAgentPanelOpen?: boolean
  onToggleAgentPanel?: () => void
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
    dotClassName: 'bg-primary animate-pulse',
    textClassName: 'text-primary',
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
  isSidebarOpen = true,
  onToggleSidebar,
  sidebarToggleRef,
  agentPanelControls = 'live-ai-specialists',
  agentPanelToggleRef,
  isAgentPanelOpen = true,
  onToggleAgentPanel,
}: ChatHeaderProps) {
  const currentStatus = statusDetails[status]

  return (
    <header className="flex h-full min-w-0 items-center gap-3 border-b border-outline-variant bg-background/80 px-3 backdrop-blur-md sm:px-4 md:px-6">
      {onToggleSidebar ? (
        <SidebarTrigger
          buttonRef={sidebarToggleRef}
          controls="primary-navigation"
          isOpen={isSidebarOpen}
          onClick={onToggleSidebar}
        />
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
            <span className="truncate font-semibold text-on-surface">
              {specialist.name}
            </span>
            <span aria-hidden="true" className="text-outline">
              ·
            </span>
            <span className="truncate text-on-surface-variant">
              {specialist.role}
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

      {onToggleAgentPanel ? (
        <button
          aria-controls={agentPanelControls}
          aria-expanded={isAgentPanelOpen}
          aria-label={
            isAgentPanelOpen
              ? 'Collapse live AI specialists'
              : 'Expand live AI specialists'
          }
          className="flex size-10 shrink-0 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-primary"
          onClick={onToggleAgentPanel}
          ref={agentPanelToggleRef}
          type="button"
        >
          <UsersRound aria-hidden="true" className="size-5" />
        </button>
      ) : null}
    </header>
  )
}
