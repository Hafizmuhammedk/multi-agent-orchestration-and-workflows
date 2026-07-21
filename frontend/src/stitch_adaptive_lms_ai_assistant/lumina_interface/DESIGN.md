---
name: Lumina Interface
colors:
  surface: '#12131a'
  surface-dim: '#12131a'
  surface-bright: '#383940'
  surface-container-lowest: '#0c0e14'
  surface-container-low: '#1a1b22'
  surface-container: '#1e1f26'
  surface-container-high: '#282a31'
  surface-container-highest: '#33343c'
  on-surface: '#e2e1eb'
  on-surface-variant: '#ccc3d8'
  inverse-surface: '#e2e1eb'
  inverse-on-surface: '#2f3037'
  outline: '#958da1'
  outline-variant: '#4a4455'
  surface-tint: '#d2bbff'
  primary: '#d2bbff'
  on-primary: '#3f008e'
  primary-container: '#7c3aed'
  on-primary-container: '#ede0ff'
  inverse-primary: '#732ee4'
  secondary: '#c7c5d3'
  on-secondary: '#302f3a'
  secondary-container: '#494854'
  on-secondary-container: '#b9b7c5'
  tertiary: '#ffb784'
  on-tertiary: '#4f2500'
  tertiary-container: '#a15100'
  on-tertiary-container: '#ffe0cd'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#eaddff'
  primary-fixed-dim: '#d2bbff'
  on-primary-fixed: '#25005a'
  on-primary-fixed-variant: '#5a00c6'
  secondary-fixed: '#e4e1ef'
  secondary-fixed-dim: '#c7c5d3'
  on-secondary-fixed: '#1b1b25'
  on-secondary-fixed-variant: '#464651'
  tertiary-fixed: '#ffdcc6'
  tertiary-fixed-dim: '#ffb784'
  on-tertiary-fixed: '#301400'
  on-tertiary-fixed-variant: '#713700'
  background: '#12131a'
  on-background: '#e2e1eb'
  surface-variant: '#33343c'
typography:
  display:
    fontFamily: Geist
    fontSize: 48px
    fontWeight: '700'
    lineHeight: '1.1'
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Geist
    fontSize: 32px
    fontWeight: '600'
    lineHeight: '1.2'
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Geist
    fontSize: 24px
    fontWeight: '600'
    lineHeight: '1.3'
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: '1.6'
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.6'
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.5'
  code-snippet:
    fontFamily: JetBrains Mono
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.5'
  label-caps:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: '1'
    letterSpacing: 0.05em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
  max-width-chat: 800px
---

## Brand & Style

The design system is engineered for a high-end AI Chatbot module within a Learning Management System. It balances the precision of developer tools with the accessibility of modern productivity suites. The brand personality is **intelligent, focused, and sophisticated**, designed to feel like an essential companion rather than a secondary tool.

The visual style is **High-End Minimalism** with a subtle **Glassmorphic** influence. It prioritizes content clarity through generous whitespace and a "Dark Mode First" approach. The interface relies on crisp borders, purposeful motion, and a refined color palette to establish a premium feel that mirrors the efficiency of tools like Linear and Vercel.

**Key Attributes:**
- **Refinement:** Minimalist layouts that reduce cognitive load during learning.
- **Fluidity:** Soft transitions and high-radius containers that feel approachable.
- **Clarity:** Distinct typographic hierarchy to differentiate between AI responses and user input.

## Colors

The color palette is anchored in a deep, monochromatic base to ensure focus and reduce eye strain in learning environments. 

- **Primary (#7C3AED):** A vibrant "Electric Violet" used exclusively for primary actions, active states, and AI identity markers.
- **Surface (#15151F):** A deep charcoal used for message bubbles, sidebars, and card containers. This provides enough contrast against the background to create depth without using heavy shadows.
- **Background (#09090B):** A rich black that serves as the canvas, ensuring that text and vibrant accents pop with high legibility.
- **Accents:** Use lightened tints of the primary purple (e.g., #A78BFA) for subtle hover states and soft glows behind AI-generated icons.

## Typography

This design system utilizes a trio of typefaces to manage complexity and provide a developer-friendly aesthetic.

- **Geist (Headlines):** Used for large titles and section headers. Its geometric precision conveys a modern, technical feel.
- **Inter (Body):** The workhorse for the chatbot interface. It is optimized for screen legibility, particularly for long-form AI explanations.
- **JetBrains Mono (Technical):** Dedicated to code blocks, metadata, and specialized labels. It provides a distinct visual break for technical content.

**Usage Rules:**
- Maintain high line-height (1.6) for body text to ensure readability of educational content.
- Use `label-caps` for secondary metadata like timestamps or "AI Assistant" badges.

## Layout & Spacing

The layout philosophy follows a **centered fluid column** for the chat interface, similar to Notion or ChatGPT, ensuring focus on the conversation. 

- **The Chat Column:** A fixed maximum width of 800px for optimal line length, centered within the viewport.
- **The Sidebar:** A collapsible panel (280px) for history and resources, utilizing the secondary surface color (#15151F).
- **Rhythm:** An 8px linear scale is used for all padding and margins to maintain strict alignment.
- **Mobile Adaption:** On mobile devices, sidebars transform into bottom-sheet menus. Margins are reduced from 32px to 16px to maximize horizontal space for text.

## Elevation & Depth

Depth is established through **Tonal Layering** and **Soft Ambient Shadows**. Rather than heavy black shadows, this design system uses subtle glows and color-shifted borders.

- **Level 0 (Background):** #09090B - The lowest layer.
- **Level 1 (Cards/Messages):** #15151F - Elevated above the background with a 1px border (#27272A).
- **Level 2 (Popovers/Modals):** #18181B - Uses a soft shadow: `0 8px 32px rgba(0, 0, 0, 0.4)`.
- **Active States:** Elements like the chat input or active buttons feature a 1px primary-colored glow to signify focus.

## Shapes

The design system employs a **Rounded** aesthetic with a standard 20px radius for primary containers. This "extra-rounded" approach softens the technical nature of AI, making the interface feel friendly and modern.

- **Primary Containers (Cards, Modals):** 20px (rounded-xl)
- **Chat Bubbles:** 20px, with the corner leading to the user/AI tail slightly sharpened (4px) to indicate direction.
- **Inputs & Buttons:** 12px (rounded-lg) for a more controlled, professional feel within the fluid chat flow.

## Components

### Buttons
- **Primary:** Filled #7C3AED with white text. High-contrast, 12px border radius.
- **Ghost:** No background, #7C3AED border. Used for secondary actions like "Copy Code" or "Regenerate."

### Chat Bubbles
- **AI Response:** Surface color (#15151F) with a subtle primary-colored border on the left side to denote "Identity."
- **User Message:** Transparent background with a 1px border (#27272A) to appear lighter and less dominant.

### Input Field
- **The Omnibar:** A floating input field at the bottom of the screen. 20px border radius, background #15151F, with a 1px border that glows purple on focus.

### Code Blocks
- Darker background (#000000), 12px radius, with JetBrains Mono text. Include a header for the language type and a "Copy" button in the top right.

### Chips & Badges
- Used for "Suggested Questions" or "Learning Topics." Highly rounded (pill-shaped), using #15151F with primary text color.