import {
  BriefcaseBusiness,
  CircleDollarSign,
  CodeXml,
  Compass,
  FileCheck2,
  Server,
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
    title: 'React',
    prompt: 'Explain React concepts with practical examples.',
    description: 'Components, hooks, state, and modern patterns.',
    icon: CodeXml,
  },
  {
    title: 'Node.js',
    prompt: 'Create a practical Node.js learning plan for me.',
    description: 'APIs, asynchronous code, databases, and deployment.',
    icon: Server,
  },
  {
    title: 'Admissions',
    prompt: 'Explain the admission process and required documents.',
    description: 'Eligibility, documents, deadlines, and enrollment.',
    icon: FileCheck2,
  },
  {
    title: 'Fees',
    prompt: 'What should I know about course fees and payment plans?',
    description: 'Tuition, scholarships, and installment options.',
    icon: CircleDollarSign,
  },
  {
    title: 'Placements',
    prompt: 'How can I prepare for placement opportunities?',
    description: 'Portfolio, résumé, interviews, and job preparation.',
    icon: BriefcaseBusiness,
  },
  {
    title: 'Career Roadmap',
    prompt: 'Create a personalized technology career roadmap for me.',
    description: 'Turn your goals into a focused learning path.',
    icon: Compass,
  },
]

interface SuggestedQuestionsProps {
  onSelect: (question: string) => void
}

export function SuggestedQuestions({ onSelect }: SuggestedQuestionsProps) {
  return (
    <section className="my-auto w-full py-6" aria-labelledby="suggestions-title">
      <div className="mb-8 text-center">
        <p className="mb-2 text-sm font-medium text-primary">Good Evening,</p>
        <h2
          className="font-heading text-2xl font-semibold text-on-surface sm:text-3xl"
          id="suggestions-title"
        >
          Welcome back.
        </h2>
        <p className="mt-2 text-sm text-on-surface-variant/70 sm:text-base">
          How can I help you today?
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {suggestedQuestions.map((question) => {
          const Icon = question.icon

          return (
            <button
              className="rounded-xl border border-outline-variant bg-surface-container p-4 text-left shadow-sm transition-[background-color,border-color,transform] hover:-translate-y-0.5 hover:border-primary/40 hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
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
