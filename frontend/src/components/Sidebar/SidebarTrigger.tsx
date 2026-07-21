import { PanelLeftOpen } from 'lucide-react'

interface SidebarTriggerProps {
  onClick: () => void
}

export function SidebarTrigger({ onClick }: SidebarTriggerProps) {
  return (
    <button
      aria-label="Open navigation"
      className="fixed left-3 top-3 z-30 flex size-10 items-center justify-center rounded-xl border border-outline-variant bg-surface-container-low text-primary shadow-lg transition-colors hover:bg-surface-container-high md:hidden"
      onClick={onClick}
      type="button"
    >
      <PanelLeftOpen aria-hidden="true" className="size-5" />
    </button>
  )
}
