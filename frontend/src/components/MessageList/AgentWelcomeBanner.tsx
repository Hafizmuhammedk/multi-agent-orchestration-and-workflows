import { FileCheck } from 'lucide-react'
import type { Agent, RagUploadResponse } from '../../types/chat'
import { SiriOrb } from '../smoothui'

const descriptions: Record<Agent['id'], string> = {
  'course-advisor': 'Helps with courses, admissions, recommendations, and learning paths.',
  'financial-manager': 'Answers questions about fees, pricing, payments, and scholarships.',
  'web-mentor': 'Answers questions using information from PDFs uploaded to this conversation.',
}

interface AgentWelcomeBannerProps {
  specialist: Agent
  uploadedPdf?: RagUploadResponse | null
}

export function AgentWelcomeBanner({ specialist, uploadedPdf }: AgentWelcomeBannerProps) {
  return (
    <section
      className="mb-4 flex items-center gap-3.5 rounded-2xl p-4 shadow-xs transition-all"
      style={{
        background: 'var(--bg-container)',
        border: '1px solid var(--border-default)',
      }}
    >
      <div className="shrink-0">
        <SiriOrb size="32px" state="idle" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h2 className="font-heading text-sm font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            {specialist.name}
          </h2>
          <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            {specialist.role}
          </span>
        </div>
        <p className="mt-0.5 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {descriptions[specialist.id]}
        </p>
        {uploadedPdf ? (
          <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs font-medium" style={{ color: 'var(--color-success)' }} title={uploadedPdf.file_name}>
            <FileCheck aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">{uploadedPdf.file_name} indexed</span>
          </p>
        ) : null}
      </div>
      <span className="flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium backdrop-blur-xs" style={{ background: 'var(--accent-bg)', color: 'var(--color-success)' }}>
        <span aria-hidden="true" className="size-1.5 rounded-full animate-pulse" style={{ background: 'currentColor' }} />
        Ready
      </span>
    </section>
  )
}

