import type { Conversation, Specialist } from '../types/chat'

export const specialists = {
  courseAdvisor: {
    id: 'course-advisor',
    name: 'Alex',
    role: 'Course Advisor',
  },
  financialManager: {
    id: 'financial-manager',
    name: 'Simon',
    role: 'Financial Manager',
  },
  webMentor: {
    id: 'web-mentor',
    name: 'Noonu Bro',
    role: 'AI & Web Mentor',
  },
} as const satisfies Record<string, Specialist>

export const initialConversations: Conversation[] = [
  {
    id: 'mern-basics',
    title: 'MERN Stack Basics',
    group: 'Today',
    specialist: specialists.webMentor,
    messages: [
      {
        id: 'mern-user',
        role: 'user',
        content: 'Can you summarize the MERN stack and show me a React example?',
        timestamp: '2m ago',
      },
      {
        id: 'mern-assistant',
        role: 'assistant',
        content: `The **MERN stack** uses JavaScript across the application:

- **MongoDB** stores document data.
- **Express** handles server routing.
- **React** builds the interface.
- **Node.js** runs the server.

\`\`\`tsx
function Welcome({ name }: { name: string }) {
  return <h1>Hello, {name}</h1>
}
\`\`\``,
        timestamp: '2m ago',
      },
    ],
  },
  {
    id: 'course-fees',
    title: 'Course fees and payment plans',
    group: 'Today',
    specialist: specialists.financialManager,
    messages: [
      {
        id: 'fees-user',
        role: 'user',
        content: 'What payment plans are available for course fees?',
        timestamp: '1h ago',
      },
      {
        id: 'fees-assistant',
        role: 'assistant',
        content:
          'Payment plans normally depend on the selected course and intake. I can help compare **installments**, **scholarships**, and available payment deadlines.',
        timestamp: '1h ago',
      },
    ],
  },
  {
    id: 'react-hooks',
    title: 'Debugging a custom React hook',
    group: 'Previous 7 days',
    specialist: specialists.webMentor,
    messages: [
      {
        id: 'hooks-user',
        role: 'user',
        content: 'How can I debug a custom React hook?',
        timestamp: 'Mon',
      },
      {
        id: 'hooks-assistant',
        role: 'assistant',
        content:
          'Start by checking the hook’s dependencies and logging each state transition. React DevTools can also reveal unexpected rerenders.',
        timestamp: 'Mon',
      },
    ],
  },
  {
    id: 'admission-process',
    title: 'Admission Process',
    group: 'Previous 7 days',
    specialist: specialists.courseAdvisor,
    messages: [],
  },
  {
    id: 'placement-support',
    title: 'Placement support',
    group: 'Previous 7 days',
    specialist: specialists.courseAdvisor,
    messages: [],
  },
]

export function detectMockSpecialist(prompt: string): Specialist {
  const normalizedPrompt = prompt.toLocaleLowerCase()

  if (/fee|payment|finance|scholarship|refund|cost/.test(normalizedPrompt)) {
    return specialists.financialManager
  }

  if (/admission|course|placement|enroll|career|exam/.test(normalizedPrompt)) {
    return specialists.courseAdvisor
  }

  return specialists.webMentor
}

export function createMockResponse(prompt: string, regenerated = false) {
  const normalizedPrompt = prompt.toLocaleLowerCase()
  const prefix = regenerated
    ? 'Here is another way to approach it:\n\n'
    : ''

  if (/mern/.test(normalizedPrompt)) {
    return `${prefix}A practical MERN roadmap is:

1. Learn **HTML, CSS, and modern JavaScript**.
2. Build interfaces with **React**.
3. Create APIs with **Node.js and Express**.
4. Store application data in **MongoDB**.
5. Combine the pieces in a small full-stack project.`
  }

  if (/hook|react/.test(normalizedPrompt)) {
    return `${prefix}For React Hooks, focus on **state**, **effects**, and dependency management.

\`\`\`tsx
useEffect(() => {
  // Synchronize with an external system here.
  return () => {
    // Clean up the subscription.
  }
}, [dependency])
\`\`\`

Keep hooks at the top level and extract repeated behavior into custom hooks.`
  }

  if (/fee|payment|finance|scholarship|cost/.test(normalizedPrompt)) {
    return `${prefix}Course fees vary by program and intake. I can help you review:

- Total tuition
- Installment schedules
- Scholarship eligibility
- Payment deadlines

For final figures, verify the amount with the institution’s official billing information.`
  }

  if (/admission|enroll/.test(normalizedPrompt)) {
    return `${prefix}The usual admission flow includes selecting a course, checking eligibility, submitting documents, completing the application, and confirming enrollment. Exact requirements can vary by intake.`
  }

  if (/placement|career|job/.test(normalizedPrompt)) {
    return `${prefix}Placement preparation should combine a focused portfolio, resume review, mock interviews, and regular applications. Start with one strong project that clearly demonstrates your role and technical decisions.`
  }

  return `${prefix}I understand your question about “${prompt.trim()}”. This is a mock response for the frontend flow. Once the backend is connected, the selected specialist will provide a detailed answer.`
}
