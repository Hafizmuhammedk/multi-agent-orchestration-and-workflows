import { CopyButton } from './CopyButton'

interface CodeBlockProps {
  code: string
  language?: string
}

export function CodeBlock({ code, language = 'text' }: CodeBlockProps) {
  return (
    <div className="my-4 overflow-hidden rounded-xl border border-outline-variant/50 bg-[#09090b]">
      <div className="flex items-center justify-between border-b border-outline-variant/40 bg-surface-container-lowest px-3 py-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-on-surface-variant/70">
          {language}
        </span>
        <CopyButton
          className="rounded-md px-2 py-1 text-xs text-on-surface-variant hover:bg-surface-container-high hover:text-primary"
          label="Copy code"
          text={code}
        />
      </div>
      <pre className="overflow-x-auto p-4 [scrollbar-color:#33343c_transparent] [scrollbar-width:thin]">
        <code className="font-mono text-[13px] leading-6 text-on-surface">
          {code}
        </code>
      </pre>
    </div>
  )
}
