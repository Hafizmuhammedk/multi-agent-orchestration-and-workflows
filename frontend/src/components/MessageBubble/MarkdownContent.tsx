import { isValidElement, type ElementType, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { TextReveal } from '@/components/unlumen-ui/text-reveal'
import { CodeBlock } from './CodeBlock'

interface MarkdownContentProps {
  content: string
  /**
   * When true, the message is still being streamed. TextReveal animation is
   * skipped while streaming to prevent the blur-reveal from repeating on every
   * incoming chunk. The animation plays once when the message is complete.
   */
  isStreaming?: boolean
  /** Reveal is reserved for a newly completed assistant message. */
  shouldReveal?: boolean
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
  const language = /language-[\w-]+/.exec(className)?.[0]?.slice(9) ?? 'text'
  const code = String(children.props.children ?? '').replace(/\n$/, '')

  return { code, language }
}

// Shared reveal animation params — slow and cinematic
const REVEAL_DURATION = 0.65
const REVEAL_STAGGER = 0.04
const REVEAL_INITIAL_DELAY = 2

function AnimatedTextNode({
  children,
  as = 'span',
  className = '',
  splitBy = 'words',
  isStreaming = false,
  shouldReveal = false,
}: {
  children?: ReactNode
  as?: ElementType
  className?: string
  splitBy?: 'words' | 'characters'
  isStreaming?: boolean
  shouldReveal?: boolean
}) {
  // While streaming: render plain text without animation to avoid the
  // blur-reveal repeating on every incoming chunk.
  if (isStreaming || !shouldReveal) {
    const Tag: ElementType = typeof as === 'string' ? as : 'span'
    return <Tag className={className as string}>{children}</Tag>
  }

  if (typeof children === 'string' && children.trim()) {
    return (
      <TextReveal
        as={as}
        className={className}
        duration={REVEAL_DURATION}
        initialDelay={REVEAL_INITIAL_DELAY}
        once={true}
        triggerOnMount={true}
        splitBy={splitBy}
        staggerDelay={REVEAL_STAGGER}
        text={children}
      />
    )
  }

  if (Array.isArray(children)) {
    return (
      <span className={className}>
        {children.map((child, index) => {
          if (typeof child === 'string' && child.trim()) {
            return (
              <TextReveal
                as="span"
                duration={REVEAL_DURATION}
                initialDelay={REVEAL_INITIAL_DELAY}
                key={`${index}-${child.slice(0, 10)}`}
                once={true}
                triggerOnMount={true}
                splitBy={splitBy}
                staggerDelay={REVEAL_STAGGER}
                text={child}
              />
            )
          }
          return child
        })}
      </span>
    )
  }

  const Tag: ElementType = typeof as === 'string' ? as : 'span'
  return <Tag className={className as string}>{children}</Tag>
}

export function MarkdownContent({ content, isStreaming = false, shouldReveal = false }: MarkdownContentProps) {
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
              <AnimatedTextNode as="div" isStreaming={isStreaming} shouldReveal={shouldReveal}>{children}</AnimatedTextNode>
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
            <AnimatedTextNode
              as="h1"
              className="mb-3 mt-5 font-heading text-xl font-semibold text-on-surface first:mt-0"
              isStreaming={isStreaming}
              shouldReveal={shouldReveal}
            >
              {children}
            </AnimatedTextNode>
          ),
          h2: ({ children }) => (
            <AnimatedTextNode
              as="h2"
              className="mb-2 mt-5 font-heading text-lg font-semibold text-on-surface first:mt-0"
              isStreaming={isStreaming}
              shouldReveal={shouldReveal}
            >
              {children}
            </AnimatedTextNode>
          ),
          h3: ({ children }) => (
            <AnimatedTextNode
              as="h3"
              className="mb-2 mt-4 font-heading font-semibold text-on-surface first:mt-0"
              isStreaming={isStreaming}
              shouldReveal={shouldReveal}
            >
              {children}
            </AnimatedTextNode>
          ),
          hr: () => (
            <hr
              className="my-5"
              style={{ borderColor: 'rgba(30, 34, 64, 0.6)' }}
            />
          ),
          li: ({ children }) => (
            <li className="pl-1">
              <AnimatedTextNode as="span" isStreaming={isStreaming} shouldReveal={shouldReveal}>{children}</AnimatedTextNode>
            </li>
          ),
          ol: ({ children }) => (
            <ol className="my-3 list-decimal space-y-1 pl-6">{children}</ol>
          ),
          p: ({ children }) => (
            <div className="my-3 first:mt-0 last:mb-0">
              <AnimatedTextNode as="p" isStreaming={isStreaming} shouldReveal={shouldReveal}>{children}</AnimatedTextNode>
            </div>
          ),
          pre: ({ children }) => {
            const { code, language } = getCodeBlockDetails(children)
            return <CodeBlock code={code} language={language} />
          },
          strong: ({ children }) => (
            <strong className="font-semibold" style={{ color: '#c4b5fd' }}>
              <AnimatedTextNode as="span" isStreaming={isStreaming} shouldReveal={shouldReveal}>{children}</AnimatedTextNode>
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
              <AnimatedTextNode as="span" isStreaming={isStreaming} shouldReveal={shouldReveal}>{children}</AnimatedTextNode>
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
              <AnimatedTextNode as="span" isStreaming={isStreaming} shouldReveal={shouldReveal}>{children}</AnimatedTextNode>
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
