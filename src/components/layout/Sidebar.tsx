import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { fileUrl } from '../../api/client'
import type { User } from '../../types/user'

export interface SidebarLink {
  to: string
  label: string
  end?: boolean
  count?: number
}

export interface SidebarGroup {
  title: string
  links: SidebarLink[]
}

interface SidebarProps {
  user: User
  subtitle: string
  groups: SidebarGroup[]
}

// Gets the first letters of a name, for example SH for Sara Haddad.
export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('')
}

// The side menu of the admin and customer pages.
export default function Sidebar({ user, subtitle, groups }: SidebarProps) {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  const totalCount = groups.flatMap((group) => group.links).reduce((sum, link) => sum + (link.count ?? 0), 0)

  return (
    <aside className={`sidebar ${open ? 'open' : ''}`}>
      <div className="sidebar-user">
        <span className="avatar">
          {user.profileImageUrl ? <img src={fileUrl(user.profileImageUrl) ?? ''} alt="" /> : initials(user.fullName)}
        </span>
        <div>
          <strong>{user.fullName}</strong>
          <span>{subtitle}</span>
        </div>
      </div>
      <button type="button" className="sidebar-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span>
          Menu
          {!open && totalCount > 0 && <span className="nav-count">{totalCount}</span>}
        </span>
        <span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      <div className="sidebar-links">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="sidebar-section">{group.title}</p>
            <nav aria-label={group.title}>
              {group.links.map((link) => (
                <NavLink key={link.to} to={link.to} end={link.end}>
                  {link.label}
                  {Boolean(link.count) && <span className="nav-count">{link.count}</span>}
                </NavLink>
              ))}
            </nav>
          </div>
        ))}
      </div>
    </aside>
  )
}
