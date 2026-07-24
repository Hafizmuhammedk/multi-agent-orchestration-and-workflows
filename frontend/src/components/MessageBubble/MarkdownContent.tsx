import { isValidElement, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { CodeBlock } from './CodeBlock'

interface MarkdownContentProps {
  content: string
}

interface MarkdownCodeElementProps {
  children?: ReactNode
  className?: string
}

function getCodeBlockDetails(children: ReactNode) {
  if (!isValidElement<MarkdownCodeElementProps>(children)) {
    return { code: String(children ?? ''), language: 'text' }
  }

  const className = children.props.className ?? ''
  const language = /language-([\w-]+)/.exec(className)?.[1] ?? 'text'
  const code = String(children.props.children ?? '').replace(/\n$/, '')

  return { code, language }
}

export function MarkdownContent({ content }: MarkdownContentProps) {
  return (
    <div className="min-w-0 text-sm leading-7 text-on-surface sm:text-base">
      <ReactMarkdown
        components={{
          a: ({ children, ...props }) => (
            <a
              {...props}
              className="font-medium text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:decoration-primary"
              rel="noreferrer"
              target="_blank"
            >
              {children}
            </a>
          ),
          blockquote: ({ children }) => (
            <blockquote
              className="my-4 pl-4 text-on-surface-variant"
              style={{ borderLeft: '2px solid rgba(124, 106, 244, 0.5)' }}
            >
              {children}
            </blockquote>
          ),
          code: ({ children, className, ...props }) => (
            <code
              {...props}
              className={`${className ?? ''} rounded px-1.5 py-0.5 font-mono text-[0.875em]`}
              style={{
                background: 'rgba(124, 106, 244, 0.12)',
                border: '1px solid rgba(124, 106, 244, 0.2)',
                color: '#a78bfa',
              }}
            >
              {children}
            </code>
          ),
          h1: ({ children }) => (
            <h1 className="mb-3 mt-5 font-heading text-xl font-semibold text-on-surface first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mb-2 mt-5 font-heading text-lg font-semibold text-on-surface first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mb-2 mt-4 font-heading font-semibold text-on-surface first:mt-0">
              {children}
            </h3>
          ),
          hr: () => (
            <hr
              className="my-5"
              style={{ borderColor: 'rgba(30, 34, 64, 0.6)' }}
            />
          ),
          li: ({ children }) => <li className="pl-1">{children}</li>,
          ol: ({ children }) => (
            <ol className="my-3 list-decimal space-y-1 pl-6">{children}</ol>
          ),
          p: ({ children }) => (
            <p className="my-3 first:mt-0 last:mb-0">{children}</p>
          ),
          pre: ({ children }) => {
            const { code, language } = getCodeBlockDetails(children)
            return <CodeBlock code={code} language={language} />
          },
          strong: ({ children }) => (
            <strong
              className="font-semibold"
              style={{ color: '#c4b5fd' }}
            >
              {children}
            </strong>
          ),
          table: ({ children }) => (
            <div
              className="my-4 overflow-x-auto rounded-xl"
              style={{ border: '1px solid rgba(30, 34, 64, 0.7)' }}
            >
              <table className="w-full border-collapse text-left text-sm">
                {children}
              </table>
            </div>
          ),
          td: ({ children }) => (
            <td
              className="px-3 py-2"
              style={{ borderTop: '1px solid rgba(30, 34, 64, 0.5)' }}
            >
              {children}
            </td>
          ),
          th: ({ children }) => (
            <th
              className="px-3 py-2 font-semibold"
              style={{
                background: 'rgba(124, 106, 244, 0.08)',
                color: '#a78bfa',
              }}
            >
              {children}
            </th>
          ),
          ul: ({ children }) => (
            <ul className="my-3 list-disc space-y-1 pl-6">{children}</ul>
          ),
        }}
        remarkPlugins={[remarkGfm]}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
