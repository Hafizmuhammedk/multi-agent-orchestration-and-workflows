import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

interface CopyButtonProps {
  text: string
  className?: string
  label?: string
  showLabel?: boolean
  style?: CSSProperties
}

export function CopyButton({
  text,
  className = '',
  label = 'Copy',
  showLabel = true,
  style,
}: CopyButtonProps) {
  const [isCopied, setIsCopied] = useState(false)
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (resetTimer.current) {
        clearTimeout(resetTimer.current)
      }
    },
    [],
  )

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setIsCopied(true)

      if (resetTimer.current) {
        clearTimeout(resetTimer.current)
      }

      resetTimer.current = setTimeout(() => setIsCopied(false), 2000)
    } catch {
      setIsCopied(false)
    }
  }

  const accessibleLabel = isCopied ? 'Copied' : label

  return (
    <button
      aria-label={accessibleLabel}
      className={`inline-flex items-center gap-1.5 transition-colors ${className}`}
      onClick={handleCopy}
      style={style}
      type="button"
    >
      {isCopied ? (
        <Check aria-hidden="true" className="size-4" />
      ) : (
        <Copy aria-hidden="true" className="size-4" />
      )}
      {showLabel ? <span>{accessibleLabel}</span> : null}
    </button>
  )
}
