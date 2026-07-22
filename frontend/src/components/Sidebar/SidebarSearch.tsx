import { Search, X } from 'lucide-react'

interface SidebarSearchProps {
  value: string
  onChange: (value: string) => void
}

export function SidebarSearch({ value, onChange }: SidebarSearchProps) {
  return (
    <label className="flex h-10 items-center gap-2 rounded-xl border border-outline-variant/60 bg-surface-container-low px-3 text-on-surface-variant transition-colors focus-within:border-primary-container">
      <Search aria-hidden="true" className="size-4 shrink-0" />
      <span className="sr-only">Search chats</span>
      <input
        className="min-w-0 flex-1 border-0 bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant/50"
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search chats"
        type="search"
        value={value}
      />
      {value ? (
        <button
          aria-label="Clear chat search"
          className="rounded-md p-0.5 text-on-surface-variant transition-colors hover:text-primary"
          onClick={() => onChange('')}
          type="button"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </label>
  )
}
