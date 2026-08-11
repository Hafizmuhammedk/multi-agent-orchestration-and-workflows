import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

const MAX_TOKENS = 1000
const TOKEN_STORAGE_KEY = 'ai-assistant-token-usage'
const TOKEN_DATE_KEY = 'ai-assistant-token-date'

interface TokenState {
  tokensUsed: number
  tokensRemaining: number
  maxTokens: number
  isDepleting: boolean
}

interface TokenContextValue extends TokenState {
  consumeTokensForMessage: (messageText: string) => void
  consumeTokensForResponse: (responseText: string) => void
  resetTokens: () => void
}

const TokenContext = createContext<TokenContextValue | null>(null)

function getTodayKey() {
  const d = new Date()
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function loadStoredUsage(): number {
  try {
    const storedDate = localStorage.getItem(TOKEN_DATE_KEY)
    const todayKey = getTodayKey()
    if (storedDate !== todayKey) {
      // New day — reset
      localStorage.setItem(TOKEN_DATE_KEY, todayKey)
      localStorage.setItem(TOKEN_STORAGE_KEY, '0')
      return 0
    }
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY)
    return raw ? Math.min(MAX_TOKENS, parseInt(raw, 10)) : 0
  } catch {
    return 0
  }
}

function estimateTokensFromText(text: string): number {
  // Rough estimate: 1 token per ~4 characters (GPT-style tokenization)
  return Math.max(1, Math.ceil(text.length / 4))
}

export function TokenProvider({ children }: { children: ReactNode }) {
  const [tokensUsed, setTokensUsed] = useState<number>(loadStoredUsage)
  const [isDepleting, setIsDepleting] = useState(false)
  const depletingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Persist to localStorage whenever tokensUsed changes
  useEffect(() => {
    localStorage.setItem(TOKEN_STORAGE_KEY, String(tokensUsed))
    localStorage.setItem(TOKEN_DATE_KEY, getTodayKey())
  }, [tokensUsed])

  const markDepleting = useCallback(() => {
    setIsDepleting(true)
    if (depletingTimerRef.current) clearTimeout(depletingTimerRef.current)
    depletingTimerRef.current = setTimeout(() => setIsDepleting(false), 2000)
  }, [])

  const consumeTokens = useCallback((amount: number) => {
    setTokensUsed((current) => {
      const next = Math.min(MAX_TOKENS, current + amount)
      if (next > current) markDepleting()
      return next
    })
  }, [markDepleting])

  const consumeTokensForMessage = useCallback((messageText: string) => {
    consumeTokens(estimateTokensFromText(messageText))
  }, [consumeTokens])

  const consumeTokensForResponse = useCallback((responseText: string) => {
    consumeTokens(estimateTokensFromText(responseText))
  }, [consumeTokens])

  const resetTokens = useCallback(() => {
    setTokensUsed(0)
    setIsDepleting(false)
    localStorage.setItem(TOKEN_STORAGE_KEY, '0')
  }, [])

  const tokensRemaining = Math.max(0, MAX_TOKENS - tokensUsed)

  return (
    <TokenContext.Provider
      value={{
        tokensUsed,
        tokensRemaining,
        maxTokens: MAX_TOKENS,
        isDepleting,
        consumeTokensForMessage,
        consumeTokensForResponse,
        resetTokens,
      }}
    >
      {children}
    </TokenContext.Provider>
  )
}

export function useTokens() {
  const ctx = useContext(TokenContext)
  if (!ctx) throw new Error('useTokens must be used inside TokenProvider')
  return ctx
}
