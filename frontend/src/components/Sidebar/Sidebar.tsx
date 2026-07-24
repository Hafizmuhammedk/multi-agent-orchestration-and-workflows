import { Plus, Settings, Sparkles, X } from 'lucide-react'
import { useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { ChatHistory } from './ChatHistory'
import type { ChatHistoryEntry } from './sidebar.types'
import { SidebarSearch } from './SidebarSearch'
import { UsageCard } from './UsageCard'

const pinnedChatsSessionKey = 'ai-assistant-pinned-chats'
const favoriteChatsSessionKey = 'ai-assistant-favorite-chats'

function getStoredChatIds(key: string) {
  try {
    return new Set<string>(JSON.parse(sessionStorage.getItem(key) ?? '[]'))
  } catch {
    return new Set<string>()
  }
}

interface SidebarProps {
  activeChatId: string | null
  chats: ChatHistoryEntry[]
  onClose?: () => void
  onChatDelete: (chatId: string) => void
  onChatRename: (chatId: string, title: string) => void
  onChatSelect: (chatId: string) => void
  onNewChat: () => void
}

export function Sidebar({
  activeChatId,
  chats,
  onClose,
  onChatDelete,
  onChatRename,
  onChatSelect,
  onNewChat,
}: SidebarProps) {
  const [searchValue, setSearchValue] = useState('')
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [pinnedChatIds, setPinnedChatIds] = useState(() =>
    getStoredChatIds(pinnedChatsSessionKey),
  )
  const [favoriteChatIds, setFavoriteChatIds] = useState(() =>
    getStoredChatIds(favoriteChatsSessionKey),
  )

  const visibleChats = useMemo(() => {
    const normalizedSearch = searchValue.trim().toLocaleLowerCase()

    const matchingChats = normalizedSearch
      ? chats.filter((chat) =>
          chat.title.toLocaleLowerCase().includes(normalizedSearch),
        )
      : chats

    return [...matchingChats].sort(
      (first, second) =>
        Number(pinnedChatIds.has(second.id)) -
        Number(pinnedChatIds.has(first.id)),
    )
  }, [chats, pinnedChatIds, searchValue])

  const toggleStoredChatId = (
    chatId: string,
    key: string,
    setIds: Dispatch<SetStateAction<Set<string>>>,
  ) => {
    setIds((current) => {
      const next = new Set(current)
      if (next.has(chatId)) next.delete(chatId)
      else next.add(chatId)
      sessionStorage.setItem(key, JSON.stringify([...next]))
      return next
    })
  }

  const handleNewChat = () => {
    setSearchValue('')
    setRenamingChatId(null)
    setRenameValue('')
    onNewChat()
    onClose?.()
  }

  const handleChatSelect = (chatId: string) => {
    onChatSelect(chatId)
    onClose?.()
  }

  const handleChatDelete = (chatId: string) => {
    onChatDelete(chatId)

    if (chatId === renamingChatId) {
      setRenamingChatId(null)
      setRenameValue('')
    }
  }

  const handleChatRenameStart = (chat: ChatHistoryEntry) => {
    setRenamingChatId(chat.id)
    setRenameValue(chat.title)
  }

  const handleChatRenameSave = () => {
    const nextTitle = renameValue.trim()

    if (renamingChatId && nextTitle) {
      onChatRename(renamingChatId, nextTitle)
    }

    setRenamingChatId(null)
    setRenameValue('')
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      <div className="flex items-center gap-3 px-1 py-1">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-container text-on-primary-container">
          <Sparkles aria-hidden="true" className="size-5" fill="currentColor" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-heading text-xl font-bold leading-tight text-primary">
            AI Assistant
          </h1>
          <p className="text-xs text-on-surface-variant/70">AI Specialist</p>
        </div>
        <button
          aria-label="Close navigation"
          className="rounded-lg p-2 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-primary md:hidden"
          onClick={onClose}
          type="button"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>

      <button
        className="flex items-center justify-center gap-2 rounded-xl bg-primary-container px-4 py-3.5 font-semibold text-on-primary-container transition-transform active:scale-[0.98]"
        onClick={handleNewChat}
        type="button"
      >
        <Plus aria-hidden="true" className="size-5" />
        New Chat
      </button>

      <SidebarSearch onChange={setSearchValue} value={searchValue} />

      <div className="min-h-0 flex-1 overflow-y-auto pr-1 [scrollbar-color:#2b2f3a_transparent] [scrollbar-width:thin]">
        <ChatHistory
          activeChatId={activeChatId}
          chats={visibleChats}
          favoriteChatIds={favoriteChatIds}
          onChatDelete={handleChatDelete}
          onChatRenameCancel={() => {
            setRenamingChatId(null)
            setRenameValue('')
          }}
          onChatRenameChange={setRenameValue}
          onChatRenameSave={handleChatRenameSave}
          onChatRenameStart={handleChatRenameStart}
          onChatSelect={handleChatSelect}
          onFavoriteToggle={(chatId) =>
            toggleStoredChatId(
              chatId,
              favoriteChatsSessionKey,
              setFavoriteChatIds,
            )
          }
          onPinToggle={(chatId) =>
            toggleStoredChatId(chatId, pinnedChatsSessionKey, setPinnedChatIds)
          }
          pinnedChatIds={pinnedChatIds}
          renameValue={renameValue}
          renamingChatId={renamingChatId}
        />
      </div>

      <div className="shrink-0 space-y-2 border-t border-outline-variant/50 pt-3">
        <button
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
          type="button"
        >
          <Settings aria-hidden="true" className="size-5" />
          Settings
        </button>
        <UsageCard limit={1000} used={750} />
      </div>
    </div>
  )
}
