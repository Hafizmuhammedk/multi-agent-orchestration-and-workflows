import { FileCheck, Sparkles } from 'lucide-react'
import type { Agent, RagUploadResponse } from '../../types/chat'

const agentGreetings: Record<string, string> = {
  'course-advisor':
    "Hello! I'm Alex, your Course Advisor. I can help you with course details, admissions, learning paths, and certifications. How can I assist you today?",
  'financial-manager':
    "Hi! I'm Simon, your Financial Manager. I can answer all your questions about course fees, EMI options, pricing, and scholarships. What would you like to know?",
  'web-mentor':
    "Welcome! I'm Ethan, your AI & Web Mentor. I'm ready to analyze your document and answer questions based on your uploaded PDF context.",
}

const agentHandles: Record<string, string[]> = {
  'course-advisor': ['Courses', 'Admissions', 'Learning Path', 'Certifications'],
  'financial-manager': ['Fees', 'EMI', 'Pricing', 'Scholarships'],
  'web-mentor': ['Document analyzing', 'Debugging', 'React', 'MERN', 'Code Review'],
}

interface AgentWelcomeBannerProps {
  specialist: Agent
  uploadedPdf?: RagUploadResponse | null
}

export function AgentWelcomeBanner({
  specialist,
  uploadedPdf,
}: AgentWelcomeBannerProps) {
  const agentKey = specialist.id || 'course-advisor'
  const greeting =
    agentGreetings[agentKey] ||
    `Hello! I'm ${specialist.name}, your ${specialist.role}. How can I assist you today?`
  const handles = agentHandles[agentKey] || []
  const initial = specialist.name ? specialist.name.charAt(0).toUpperCase() : 'A'

  return (
    <div
      className="mb-6 overflow-hidden rounded-2xl p-5 transition-all duration-300"
      style={{
        background: 'var(--bg-container)',
        border: '1px solid var(--border-default)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      {/* Top Agent Identity & Status */}
      <div className="flex items-start gap-3.5">
        <div
          className="flex size-11 shrink-0 items-center justify-center rounded-xl text-base font-bold"
          style={{
            background: 'linear-gradient(135deg, var(--accent-bright) 0%, var(--accent-main) 100%)',
            color: 'var(--bg-base)',
            boxShadow: '0 4px 16px var(--accent-glow)',
          }}
        >
          {initial}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2
              className="font-heading text-lg font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              {specialist.name}
            </h2>
            <span
              className="rounded-md px-2 py-0.5 text-xs font-semibold"
              style={{
                background: 'var(--accent-bg)',
                color: 'var(--accent-bright)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {specialist.role}
            </span>
          </div>

          <p
            className="mt-2 text-sm leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            {greeting}
          </p>
        </div>
      </div>

      {/* RAG Details Box for Ethan / PDF Session */}
      {uploadedPdf ? (
        <div
          className="mt-4 flex flex-col gap-2 rounded-xl p-3.5 sm:flex-row sm:items-center sm:justify-between"
          style={{
            background: 'var(--bg-container-high)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex size-9 shrink-0 items-center justify-center rounded-lg"
              style={{
                background: 'rgba(34, 197, 94, 0.12)',
                border: '1px solid rgba(34, 197, 94, 0.25)',
              }}
            >
              <FileCheck className="size-5" style={{ color: 'var(--color-success)' }} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="truncate text-xs font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                  title={uploadedPdf.file_name}
                >
                  {uploadedPdf.file_name}
                </span>
                <span
                  className="flex items-center gap-1 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{
                    background: 'rgba(34, 197, 94, 0.12)',
                    color: 'var(--color-success)',
                    border: '1px solid rgba(34, 197, 94, 0.25)',
                  }}
                >
                  <Sparkles className="size-2.5" />
                  Ethan RAG Active
                </span>
              </div>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                RAG Indexed · {uploadedPdf.pages > 0 ? `${uploadedPdf.pages} pages` : 'Document ready'}{' '}
                {uploadedPdf.chunks ? `(${uploadedPdf.chunks} chunks)` : ''}
              </p>
            </div>
          </div>
        </div>
      ) : (
        /* Agent Capabilities & Handles for Alex / Simon */
        <div className="mt-4 flex flex-wrap gap-1.5 pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
          {handles.map((handle) => (
            <span
              className="rounded-lg px-2.5 py-1 text-xs font-medium"
              key={handle}
              style={{
                background: 'var(--bg-container-high)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {handle}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
