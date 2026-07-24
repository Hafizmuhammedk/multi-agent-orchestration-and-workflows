import { Menu } from 'lucide-react'
import type { Ref } from 'react'

interface SidebarTriggerProps {
  buttonRef?: Ref<HTMLButtonElement>
  className?: string
  controls: string
  isOpen: boolean
  onClick: () => void
}

export function SidebarTrigger({
  buttonRef,
  className = '',
  controls,
  isOpen,
  onClick,
}: SidebarTriggerProps) {
  return (
    <button
      aria-controls={controls}
      aria-expanded={isOpen}
      aria-label={isOpen ? 'Collapse navigation' : 'Expand navigation'}
      className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-on-surface-variant transition-all duration-200 hover:text-primary ${className}`}
      style={{}}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLElement).style.background = 'rgba(124, 106, 244, 0.08)'
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLElement).style.background = ''
      }}
      onClick={onClick}
      ref={buttonRef}
      type="button"
    >
      <Menu aria-hidden="true" className="size-5" />
    </button>
  )
}
