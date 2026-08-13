import {
  BriefcaseBusiness,
  CircleDollarSign,
  Compass,
  FileCheck2,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { AIBrainIcon } from '../icons/AIBrainIcon'

interface SuggestedQuestion {
  title: string
  prompt: string
  description: string
  icon: LucideIcon
  gradient: string
  glowColor: string
  iconColor: string
}

const suggestedQuestions: SuggestedQuestion[] = [
  {
    title: 'Admissions',
    prompt: 'Explain the admission process and required documents.',
    description: 'Eligibility, documents, deadlines, and enrollment.',
    icon: FileCheck2,
    gradient: 'linear-gradient(135deg, var(--accent-bg-hover) 0%, var(--accent-bg) 100%)',
    glowColor: 'var(--accent-glow)',
    iconColor: 'var(--accent-main)',
  },
  {
    title: 'Fees',
    prompt: 'What should I know about course fees and payment plans?',
    description: 'Tuition, scholarships, and installment options.',
    icon: CircleDollarSign,
    gradient: 'linear-gradient(135deg, var(--accent-bg-hover) 0%, var(--accent-bg) 100%)',
    glowColor: 'var(--accent-glow)',
    iconColor: 'var(--accent-main)',
  },
  {
    title: 'Placements',
    prompt: 'How can I prepare for placement opportunities?',
    description: 'Portfolio, résumé, interviews, and job preparation.',
    icon: BriefcaseBusiness,
    gradient: 'linear-gradient(135deg, rgba(251,113,133,0.12) 0%, rgba(244,63,94,0.06) 100%)',
    glowColor: 'rgba(251,113,133,0.2)',
    iconColor: '#fb7185',
  },
  {
    title: 'Career Roadmap',
    prompt: 'Create a personalized technology career roadmap for me.',
    description: 'Turn your goals into a focused learning path.',
    icon: Compass,
    gradient: 'linear-gradient(135deg, rgba(34,211,238,0.12) 0%, rgba(6,182,212,0.06) 100%)',
    glowColor: 'rgba(34,211,238,0.2)',
    iconColor: '#22d3ee',
  },
]

interface SuggestedQuestionsProps {
  onSelect: (question: string) => void
}

export function SuggestedQuestions({ onSelect }: SuggestedQuestionsProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)

  return (
    <section
      className="my-auto w-full py-6"
      aria-labelledby="suggestions-title"
    >
      {/* Welcome header */}
      <div className="mb-8 text-center">
        {/* Ambient glow behind logo */}
        <div className="relative mb-5 inline-flex items-center justify-center">
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              width: 90,
              height: 90,
              borderRadius: '50%',
              background: 'radial-gradient(circle, var(--accent-glow) 0%, transparent 70%)',
              filter: 'blur(20px)',
            }}
          />
          <div
            className="relative flex size-14 items-center justify-center rounded-2xl"
            style={{
              background: 'linear-gradient(145deg, #1e2d4a 0%, #0d1828 100%)',
              border: '1px solid var(--accent-border)',
              boxShadow:
                '0 8px 32px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.04) inset, 0 0 28px var(--accent-glow)',
            }}
          >
            <AIBrainIcon size={28} style={{ color: 'var(--brand-icon)' }} />
          </div>
        </div>

        <p
          className="mb-1 text-xs font-semibold uppercase tracking-[0.12em]"
          style={{ color: 'var(--text-muted)' }}
        >
          Good Evening,
        </p>
        <h2
          className="font-heading text-2xl font-normal sm:text-3xl"
          id="suggestions-title"
          style={{
            color: 'var(--text-primary)',
            letterSpacing: '-0.02em',
          }}
        >
          Welcome back.
        </h2>
        <p
          className="mt-1.5 text-xs sm:text-sm font-normal"
          style={{ color: 'var(--text-secondary)' }}
        >
          How can I help you today?
        </p>
      </div>

      {/* Question cards compact rows/grid */}
      <div className="mx-auto grid max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
        {suggestedQuestions.map((question, index) => {
          const Icon = question.icon
          const isHovered = hoveredIndex === index

          return (
            <button
              className="group relative flex items-center gap-3 overflow-hidden rounded-xl p-3 text-left focus-visible:outline-none focus-visible:ring-2"
              key={question.title}
              onClick={() => onSelect(question.prompt)}
              type="button"
              style={{
                background: isHovered ? question.gradient : 'var(--bg-container)',
                border: `1px solid ${isHovered ? 'var(--border-strong)' : 'var(--border-default)'}`,
                boxShadow: isHovered
                  ? `0 4px 16px ${question.glowColor}`
                  : 'var(--shadow-card)',
                transform: isHovered ? 'translateY(-1px)' : undefined,
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={() => setHoveredIndex(index)}
              onMouseLeave={() => setHoveredIndex(null)}
            >
              {/* Icon container */}
              <div
                className="flex size-8 shrink-0 items-center justify-center rounded-lg"
                style={{
                  background: isHovered ? question.gradient : 'var(--bg-container-high)',
                  border: '1px solid var(--border-default)',
                  transition: 'background 0.2s ease',
                }}
              >
                <Icon
                  aria-hidden="true"
                  className="size-4"
                  style={{
                    color: isHovered ? question.iconColor : 'var(--text-secondary)',
                    transition: 'color 0.2s ease',
                  }}
                />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  className="font-sans text-xs font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {question.title}
                </h3>
                <p
                  className="mt-0.5 truncate text-[11px] leading-tight"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {question.description}
                </p>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
