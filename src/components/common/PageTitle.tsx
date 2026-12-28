import type { ReactNode } from 'react'

interface PageTitleProps {
  eyebrow: string
  title: string
  lead?: string
  actions?: ReactNode
}

// The title at the top of a page.
export default function PageTitle({ eyebrow, title, lead, actions }: PageTitleProps) {
  return (
    <header className="dash-header">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {lead && <p className="lead">{lead}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
  )
}
