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
      className={`flex size-10 shrink-0 items-center justify-center rounded-xl transition-all duration-200 ${className}`}
      style={{ color: 'var(--text-secondary)' }}
      onMouseEnter={(e) => {
        const el = e.currentTarget as HTMLElement
        el.style.background = 'var(--accent-bg)'
        el.style.color = 'var(--accent-main)'
      }}
      onMouseLeave={(e) => {
        const el = e.currentTarget as HTMLElement
        el.style.background = ''
        el.style.color = 'var(--text-secondary)'
      }}
      onClick={onClick}
      ref={buttonRef}
      type="button"
    >
      <Menu aria-hidden="true" className="size-5" />
    </button>
  )
}
