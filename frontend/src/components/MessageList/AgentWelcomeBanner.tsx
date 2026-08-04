import { FileCheck } from 'lucide-react'
import type { Agent, RagUploadResponse } from '../../types/chat'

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
    <section className="mb-4 flex items-center gap-3 rounded-lg p-3" style={{ background: 'var(--bg-container)' }}>
      <div
        className="flex size-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold"
        style={{ background: 'var(--accent-bg)', color: 'var(--accent-bright)' }}
      >
        {specialist.name.charAt(0).toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h2 className="font-heading text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{specialist.name}</h2>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{specialist.role}</span>
        </div>
        <p className="mt-0.5 text-sm leading-5" style={{ color: 'var(--text-secondary)' }}>
          {descriptions[specialist.id]}
        </p>
        {uploadedPdf ? (
          <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs" style={{ color: 'var(--color-success)' }} title={uploadedPdf.file_name}>
            <FileCheck aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">{uploadedPdf.file_name} indexed</span>
          </p>
        ) : null}
      </div>
      <span className="flex shrink-0 items-center gap-1.5 text-xs" style={{ color: 'var(--color-success)' }}>
        <span aria-hidden="true" className="size-2 rounded-full" style={{ background: 'currentColor' }} />
        Ready
      </span>
    </section>
  )
}
