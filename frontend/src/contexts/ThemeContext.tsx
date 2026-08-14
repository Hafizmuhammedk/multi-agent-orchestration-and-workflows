import { useEffect, useState, type ReactNode } from 'react'
import { ThemeContext } from './theme-context'

type Theme = 'dark' | 'light'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const stored = localStorage.getItem('ai-assistant-theme') as Theme | null
      return stored === 'light' ? 'light' : 'dark'
    } catch {
      return 'dark'
    }
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    if (theme === 'dark') {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
    try {
      localStorage.setItem('ai-assistant-theme', theme)
    } catch {
      /* ignore */
    }
  }, [theme])

  const toggleTheme = (event?: any) => {
    const doc = document as any
    if (!doc.startViewTransition) {
      setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
      return
    }

    let x = window.innerWidth / 2
    let y = window.innerHeight / 2

    const target = event?.currentTarget || event?.target
    if (target && typeof target.getBoundingClientRect === 'function') {
      const rect = target.getBoundingClientRect()
      x = rect.left + rect.width / 2
      y = rect.top + rect.height / 2
    } else if (event && typeof event.clientX === 'number') {
      x = event.clientX
      y = event.clientY
    }

    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    )

    document.documentElement.style.setProperty('--vt-x', `${x}px`)
    document.documentElement.style.setProperty('--vt-y', `${y}px`)
    document.documentElement.style.setProperty('--vt-r', `${endRadius}px`)

    doc.startViewTransition(() => {
      setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
    })
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}
