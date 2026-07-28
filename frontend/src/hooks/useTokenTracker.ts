import { useCallback, useEffect, useState } from 'react'

const TOKEN_STORAGE_KEY = 'ai_assistant_token_usage'
const DEFAULT_MAX_DAILY_TOKENS = 10000

interface StoredTokenState {
  tokensUsed: number
  lastResetDate: string
  maxTokens: number
}

function getTodayDateString(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function loadInitialTokenState(defaultMax: number): StoredTokenState {
  const today = getTodayDateString()
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredTokenState>
      if (parsed.lastResetDate === today) {
        return {
          tokensUsed: typeof parsed.tokensUsed === 'number' ? Math.max(0, parsed.tokensUsed) : 0,
          lastResetDate: today,
          maxTokens: typeof parsed.maxTokens === 'number' ? parsed.maxTokens : defaultMax,
        }
      }
    }
  } catch {
    // If local storage parsing fails, default to a fresh state
  }

  return {
    tokensUsed: 0,
    lastResetDate: today,
    maxTokens: defaultMax,
  }
}

export function useTokenTracker(maxDailyTokens = DEFAULT_MAX_DAILY_TOKENS) {
  const [tokenState, setTokenState] = useState<StoredTokenState>(() =>
    loadInitialTokenState(maxDailyTokens),
  )

  // Check for midnight rollover
  const checkDailyReset = useCallback(() => {
    const today = getTodayDateString()
    setTokenState((current) => {
      if (current.lastResetDate !== today) {
        const newState = {
          tokensUsed: 0,
          lastResetDate: today,
          maxTokens: current.maxTokens || maxDailyTokens,
        }
        try {
          localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(newState))
        } catch {
          // Ignore storage errors
        }
        return newState
      }
      return current
    })
  }, [maxDailyTokens])

  // Periodically check if midnight has passed (e.g. every minute)
  useEffect(() => {
    checkDailyReset()
    const interval = setInterval(checkDailyReset, 60000)
    return () => clearInterval(interval)
  }, [checkDailyReset])

  const consumeTokens = useCallback((count: number) => {
    if (!count || count <= 0) return

    setTokenState((current) => {
      const today = getTodayDateString()
      const isNewDay = current.lastResetDate !== today
      const currentUsed = isNewDay ? 0 : current.tokensUsed
      const newUsed = Math.min(current.maxTokens, currentUsed + count)

      const updated = {
        tokensUsed: newUsed,
        lastResetDate: today,
        maxTokens: current.maxTokens,
      }

      try {
        localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(updated))
      } catch {
        // Ignore storage write failures
      }

      return updated
    })
  }, [])

  const resetTokens = useCallback(() => {
    const today = getTodayDateString()
    const resetState = {
      tokensUsed: 0,
      lastResetDate: today,
      maxTokens: maxDailyTokens,
    }
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(resetState))
    } catch {
      // Ignore
    }
    setTokenState(resetState)
  }, [maxDailyTokens])

  const tokensRemaining = Math.max(0, tokenState.maxTokens - tokenState.tokensUsed)
  const percentageRemaining = Math.min(100, Math.max(0, Math.round((tokensRemaining / tokenState.maxTokens) * 100)))
  const isLimitReached = tokensRemaining <= 0

  return {
    tokensRemaining,
    tokensUsed: tokenState.tokensUsed,
    maxTokens: tokenState.maxTokens,
    percentageRemaining,
    isLimitReached,
    consumeTokens,
    resetTokens,
  }
}
