import { motion, useInView, type Variants } from 'framer-motion'
import { useRef, useState, useEffect, type ElementType, type ReactNode } from 'react'

export interface TextRevealProps {
  text?: string
  children?: ReactNode
  as?: ElementType
  splitBy?: 'words' | 'characters'
  staggerDelay?: number
  duration?: number
  once?: boolean
  /**
   * When `true`, the animation fires immediately on mount, bypassing the
   * viewport / scroll trigger. Ideal for chat messages where new content is
   * always already visible on screen.
   */
  triggerOnMount?: boolean
  /**
   * Seconds to wait before the first word/character begins to reveal.
   * Defaults to 2 for a slow, cinematic feel on chat messages.
   */
  initialDelay?: number
  className?: string
  style?: React.CSSProperties
}

/**
 * Returns the appropriate Framer Motion component for a given HTML tag.
 * Uses `motion[tag]` indexing (safe across all Framer Motion versions) instead
 * of the newer `motion.create()` API which was added in v11.
 */
function getMotionTag(tag: ElementType): React.ComponentType<any> {
  if (typeof tag === 'string' && tag in motion) {
    return (motion as Record<string, any>)[tag]
  }
  // For unknown / unsupported tags we fall back to motion.span so text flow
  // is preserved (block-level fallback like div would break inline contexts).
  return motion.span
}

export function TextReveal({
  text,
  children,
  as = 'p',
  splitBy = 'words',
  staggerDelay = 0.04,
  duration = 0.65,
  once = true,
  triggerOnMount = false,
  initialDelay = 2,
  className = '',
  style,
}: TextRevealProps) {
  const ref = useRef<HTMLElement>(null)

  // Viewport-scroll based trigger (used when triggerOnMount is false).
  const isInView = useInView(ref as React.RefObject<Element>, {
    once,
    margin: '0px 0px',
  })

  // Mount-based trigger: fires on first render, independent of scroll position.
  const [mountVisible, setMountVisible] = useState(false)
  useEffect(() => {
    if (triggerOnMount) {
      // Small rAF delay lets the element paint first so the animation is visible.
      const id = requestAnimationFrame(() => setMountVisible(true))
      return () => cancelAnimationFrame(id)
    }
  }, [triggerOnMount])

  const shouldAnimate = triggerOnMount ? mountVisible : isInView

  const rawText = text ?? (typeof children === 'string' ? children : '')

  const containerVariants: Variants = {
    hidden: { opacity: 1 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: staggerDelay,
        delayChildren: initialDelay,
      },
    },
  }

  const itemVariants: Variants = {
    hidden: {
      opacity: 0,
      filter: 'blur(8px)',
      y: 4,
      scale: 0.97,
    },
    visible: {
      opacity: 1,
      filter: 'blur(0px)',
      y: 0,
      scale: 1,
      transition: {
        duration,
        ease: [0.2, 0.65, 0.3, 0.9],
      },
    },
  }
  // Non-string children: render with the target tag directly (no animation
  // possible without splitting).
  if (!rawText && children) {
    const Tag: ElementType = typeof as === 'string' ? as : 'span'
    return (
      <Tag className={className as string} style={style}>
        {children}
      </Tag>
    )
  }
  if (!rawText) return null

  const MotionTag = getMotionTag(as)

  if (splitBy === 'characters') {
    const chars = Array.from(rawText)
    return (
      <MotionTag
        ref={ref}
        animate={shouldAnimate ? 'visible' : 'hidden'}
        className={`inline ${className}`}
        initial="hidden"
        style={style}
        variants={containerVariants}
      >
        {chars.map((char, index) => (
          <motion.span
            className="inline-block"
            key={`${index}-${char}`}
            style={{ willChange: 'transform, filter, opacity' }}
            variants={itemVariants}
          >
            {char === ' ' ? '\u00A0' : char}
          </motion.span>
        ))}
      </MotionTag>
    )
  }

  // Split by words (default)
  const words = rawText.split(' ')

  return (
    <MotionTag
      ref={ref}
      animate={shouldAnimate ? 'visible' : 'hidden'}
      className={`inline ${className}`}
      initial="hidden"
      style={style}
      variants={containerVariants}
    >
      {words.map((word, index) => (
        <motion.span
          className="inline-block"
          key={`${index}-${word}`}
          style={{ willChange: 'transform, filter, opacity' }}
          variants={itemVariants}
        >
          {word}
          {index < words.length - 1 ? '\u00A0' : ''}
        </motion.span>
      ))}
    </MotionTag>
  )
}

export default TextReveal
