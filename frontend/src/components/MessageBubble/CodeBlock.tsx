import { CopyButton } from './CopyButton'

interface CodeBlockProps {
  code: string
  language?: string
}

export function CodeBlock({ code, language = 'text' }: CodeBlockProps) {
  return (
    <div
      className="my-4 overflow-hidden rounded-xl"
      style={{
        background: '#060810',
        border: '1px solid rgba(30, 34, 64, 0.8)',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.3)',
      }}
    >
      {/* Code block header */}
      <div
        className="flex items-center justify-between px-4 py-2.5"
        style={{
          background: 'rgba(13, 15, 26, 0.8)',
          borderBottom: '1px solid rgba(30, 34, 64, 0.6)',
        }}
      >
        <span
          className="font-mono text-[10px] uppercase tracking-widest"
          style={{ color: 'rgba(124, 106, 244, 0.7)' }}
        >
          {language}
        </span>
        <CopyButton
          className="rounded-md px-2 py-1 text-xs text-on-surface-variant/60 transition-colors hover:text-primary"
          label="Copy code"
          text={code}
        />
      </div>
      <pre className="overflow-x-auto p-4">
        <code className="font-mono text-[13px] leading-6 text-on-surface/90">
          {code}
        </code>
      </pre>
    </div>
  )
}
