import { Search, X } from 'lucide-react'

interface SidebarSearchProps {
  value: string
  onChange: (value: string) => void
}

export function SidebarSearch({ value, onChange }: SidebarSearchProps) {
  return (
    <label
      className="flex h-10 items-center gap-2 rounded-xl px-3 transition-all duration-200"
      style={{
        background: 'var(--bg-container)',
        border: '1px solid var(--border-subtle)',
        color: 'var(--text-secondary)',
      }}
      onFocus={(e) => {
        const el = e.currentTarget as HTMLElement
        el.style.borderColor = 'var(--border-default)'
        el.style.boxShadow = '0 0 0 3px var(--accent-bg)'
      }}
      onBlur={(e) => {
        const el = e.currentTarget as HTMLElement
        el.style.borderColor = 'var(--border-subtle)'
        el.style.boxShadow = ''
      }}
    >
      <Search aria-hidden="true" className="size-4 shrink-0" style={{ color: 'var(--text-secondary)' }} />
      <span className="sr-only">Search chats</span>
      <input
        className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none placeholder:text-[var(--text-muted)]"
        style={{
          color: 'var(--text-primary)',
        }}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search chats"
        type="text"
        value={value}
      />
      {value ? (
        <button
          aria-label="Clear chat search"
          className="rounded-md p-0.5 transition-colors"
          onClick={() => onChange('')}
          style={{ color: 'var(--text-muted)' }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.color = 'var(--accent-main)'
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.color = 'var(--text-muted)'
          }}
          type="button"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </label>
  )
}
