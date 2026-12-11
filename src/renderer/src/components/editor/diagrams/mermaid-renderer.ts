import DOMPurify from 'dompurify'
import { createMermaidRendererStore } from '../../../../../shared/document-preview/mermaid-diagram'

export const mermaidRenderer = createMermaidRendererStore(
  async () => {
    void DOMPurify
    throw new Error('Mermaid diagrams are disabled in hard-slim builds')
  },
  async () => {
    throw new Error('KaTeX is disabled in hard-slim builds')
  }
)
