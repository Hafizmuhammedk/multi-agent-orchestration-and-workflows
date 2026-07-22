import {
  BriefcaseBusiness,
  ClipboardCheck,
  CodeXml,
  Map,
  WalletCards,
  type LucideIcon,
} from 'lucide-react'

interface SuggestedQuestion {
  title: string
  prompt: string
  description: string
  icon: LucideIcon
}

const suggestedQuestions: SuggestedQuestion[] = [
  {
    title: 'MERN roadmap',
    prompt: 'Create a MERN stack learning roadmap for me.',
    description: 'Build a structured path from fundamentals to a full-stack project.',
    icon: Map,
  },
  {
    title: 'React Hooks',
    prompt: 'Explain React Hooks with practical examples.',
    description: 'Understand state, effects, cleanup, and custom hooks.',
    icon: CodeXml,
  },
  {
    title: 'Course Fees',
    prompt: 'What should I know about course fees and payment plans?',
    description: 'Review tuition, scholarships, and installment options.',
    icon: WalletCards,
  },
  {
    title: 'Admission Process',
    prompt: 'Explain the admission process and required documents.',
    description: 'Learn about eligibility, documents, and enrollment steps.',
    icon: ClipboardCheck,
  },
  {
    title: 'Placement',
    prompt: 'How can I prepare for placement opportunities?',
    description: 'Plan your portfolio, resume, and interview preparation.',
    icon: BriefcaseBusiness,
  },
]

interface SuggestedQuestionsProps {
  onSelect: (question: string) => void
}

export function SuggestedQuestions({ onSelect }: SuggestedQuestionsProps) {
  return (
    <section className="my-auto w-full py-6" aria-labelledby="suggestions-title">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
          <CodeXml aria-hidden="true" className="size-7" />
        </div>
        <h2
          className="font-heading text-2xl font-semibold text-on-surface sm:text-3xl"
          id="suggestions-title"
        >
          How can I help?
        </h2>
        <p className="mt-2 text-sm text-on-surface-variant/70 sm:text-base">
          Choose a question or write your own message below.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {suggestedQuestions.map((question) => {
          const Icon = question.icon

          return (
            <button
              className="rounded-2xl border border-outline-variant/50 bg-surface-container-low/70 p-4 text-left backdrop-blur-xl transition-colors hover:border-primary/50 hover:bg-surface-container-low"
              key={question.title}
              onClick={() => onSelect(question.prompt)}
              type="button"
            >
              <Icon aria-hidden="true" className="mb-3 size-5 text-primary" />
              <h3 className="font-semibold text-on-surface">{question.title}</h3>
              <p className="mt-1 text-xs leading-5 text-on-surface-variant/70">
                {question.description}
              </p>
            </button>
          )
        })}
      </div>
    </section>
  )
}
