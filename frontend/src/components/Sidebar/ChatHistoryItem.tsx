import { Check, Pencil, Trash2, X } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import type { ChatHistoryEntry } from './sidebar.types'

interface ChatHistoryItemProps {
  chat: ChatHistoryEntry
  isActive: boolean
  isRenaming: boolean
  renameValue: string
  onDelete: () => void
  onRenameCancel: () => void
  onRenameChange: (value: string) => void
  onRenameSave: () => void
  onRenameStart: () => void
  onSelect: () => void
}

export function ChatHistoryItem({
  chat,
  isActive,
  isRenaming,
  renameValue,
  onDelete,
  onRenameCancel,
  onRenameChange,
  onRenameSave,
  onRenameStart,
  onSelect,
}: ChatHistoryItemProps) {
  const handleRenameKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      onRenameSave()
    }

    if (event.key === 'Escape') {
      onRenameCancel()
    }
  }

  if (isRenaming) {
    return (
      <div className="flex items-center gap-1 rounded-xl bg-surface-container-high p-1.5">
        <input
          aria-label={`Rename ${chat.title}`}
          autoFocus
          className="min-w-0 flex-1 rounded-lg border border-primary-container bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface outline-none"
          maxLength={80}
          onChange={(event) => onRenameChange(event.target.value)}
          onKeyDown={handleRenameKeyDown}
          value={renameValue}
        />
        <button
          aria-label="Save chat name"
          className="rounded-lg p-1.5 text-primary transition-colors hover:bg-primary/10"
          onClick={onRenameSave}
          type="button"
        >
          <Check aria-hidden="true" className="size-4" />
        </button>
        <button
          aria-label="Cancel rename"
          className="rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-highest"
          onClick={onRenameCancel}
          type="button"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
    )
  }

  return (
    <div
      className={`group flex items-center rounded-xl transition-colors ${
        isActive
          ? 'bg-surface-container-high text-on-surface'
          : 'text-on-surface-variant hover:bg-surface-container-low'
      }`}
    >
      <button
        aria-current={isActive ? 'page' : undefined}
        className="min-w-0 flex-1 truncate px-3 py-2.5 text-left text-sm"
        onClick={onSelect}
        title={chat.title}
        type="button"
      >
        {chat.title}
      </button>
      <div className="flex shrink-0 items-center pr-1 opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
        <button
          aria-label={`Rename ${chat.title}`}
          className="rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-primary"
          onClick={onRenameStart}
          type="button"
        >
          <Pencil aria-hidden="true" className="size-3.5" />
        </button>
        <button
          aria-label={`Delete ${chat.title}`}
          className="rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-red-400/10 hover:text-red-300"
          onClick={onDelete}
          type="button"
        >
          <Trash2 aria-hidden="true" className="size-3.5" />
        </button>
      </div>
    </div>
  )
}
