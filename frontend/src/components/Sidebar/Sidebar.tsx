import { Plus, X } from 'lucide-react'
import { useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { useTokens } from '../../contexts/TokenContext'
import type { Agent } from '../../types/chat'
import { AIBrainIcon } from '../icons/AIBrainIcon'
import { ChatHistory } from './ChatHistory'
import type { ChatHistoryEntry } from './sidebar.types'
import { SidebarSearch } from './SidebarSearch'
import { UsageCard } from './UsageCard'
import { UserAvatarPopover } from './UserAvatarPopover'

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
  currentSpecialist: Agent
  onClose?: () => void
  onChatDelete: (chatId: string) => void
  onChatRename: (chatId: string, title: string) => void
  onChatSelect: (chatId: string) => void
  onNewChat: () => void
}

export function Sidebar({
  activeChatId,
  chats,
  currentSpecialist,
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
    <div
      className="flex h-full min-h-0 flex-col gap-3.5 overflow-y-auto px-4 pt-5 pb-4"
      style={{ background: 'var(--bg-surface)' }}
    >
      {/* 1. TOP MODULE: Header, Combined New Chat & Search */}
      <div className="flex flex-col gap-2 shrink-0">
        {/* Sidebar header */}
        <div className="flex items-center justify-between gap-3 px-1 py-1 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div
              className="flex size-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                background: 'linear-gradient(145deg, #1a2740 0%, #0f1a2e 100%)',
                border: '1px solid var(--border-default)',
                boxShadow: '0 0 18px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.05)',
              }}
            >
              <AIBrainIcon size={20} style={{ color: 'var(--brand-icon)' }} />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-sans text-base font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
                AI Assistant
              </h1>
              <p className="flex items-center gap-1 text-xs truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{currentSpecialist.name}</span>
                <span style={{ opacity: 0.5 }}>·</span>
                <span className="truncate">{currentSpecialist.role}</span>
              </p>
            </div>
          </div>
          <button
            aria-label="Close navigation"
            className="rounded-lg p-2 transition-colors md:hidden shrink-0"
            onClick={onClose}
            style={{ color: 'var(--text-secondary)' }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'var(--bg-container-high)'
              ;(e.currentTarget as HTMLElement).style.color = 'var(--accent-main)'
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = ''
              ;(e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)'
            }}
            type="button"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>

        {/* Combined Search & New Chat row */}
        <div className="flex items-center gap-2 mt-1.5 shrink-0">
          <div className="min-w-0 flex-1">
            <SidebarSearch onChange={setSearchValue} value={searchValue} />
          </div>
          <div className="group relative flex items-center justify-center shrink-0">
            <button
              aria-label="New Chat"
              className="relative flex size-10 shrink-0 items-center justify-center rounded-xl font-bold transition-all duration-200 hover:scale-[1.03] active:scale-[0.97] cursor-pointer"
              onClick={handleNewChat}
              style={{
                background: 'linear-gradient(135deg, var(--accent-bright) 0%, var(--accent-main) 100%)',
                boxShadow: '0 4px 16px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.18)',
                color: 'var(--bg-base)',
              }}
              type="button"
            >
              <Plus aria-hidden="true" className="size-5 transition-transform duration-200 group-hover:rotate-90" />
            </button>

            {/* Hover floating title tooltip - aligned strictly inside sidebar */}
            <div
              className="pointer-events-none absolute bottom-full right-0 mb-2 hidden group-hover:flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold shadow-xl z-50 transition-all duration-200"
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-default)',
                color: 'var(--text-primary)',
                boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
              }}
            >
              <span>New Chat</span>
            </div>
          </div>
        </div>
      </div>

      {/* Chat History List */}
      <div className="min-h-[100px] flex-1 overflow-y-auto pr-0.5">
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
          renameValue={renameValue}
          renamingChatId={renamingChatId}
        />
      </div>

      {/* Bottom section: Token usage + User avatar */}
      <div className="shrink-0 flex flex-col gap-2.5 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <TokenUsageBar />
        <UserAvatarPopover />
      </div>
    </div>
  )
}

function TokenUsageBar() {
  const { tokensRemaining, maxTokens, tokensUsed, isDepleting, resetCountdown } = useTokens()
  return (
    <UsageCard
      isDepleting={isDepleting}
      maxTokens={maxTokens}
      resetCountdown={resetCountdown}
      tokensRemaining={tokensRemaining}
      tokensUsed={tokensUsed}
    />
  )
}
