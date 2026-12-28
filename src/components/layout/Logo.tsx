import { useId } from 'react'
import { Link } from 'react-router-dom'

/**
 * DriveEase mark: a slanted badge holding a "D" drawn as a race track.
 * The dashed centre line loops around the track like a car driving,
 * speed lines streak in from the left, and a light glint sweeps across on hover.
 */
export function LogoMark({ size = 52 }: { size?: number }) {
  const id = useId().replace(/:/g, '')
  const badge = 'M15 3 H69 L58 45 H4 Z'

  return (
    <svg className="logo-mark" width={size} height={(size * 48) / 72} viewBox="0 0 72 48" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#24242c" />
          <stop offset="1" stopColor="#0b0b0e" />
        </linearGradient>
        <linearGradient id={`${id}-red`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff2d3a" />
          <stop offset="0.55" stopColor="#e8000d" />
          <stop offset="1" stopColor="#8f0008" />
        </linearGradient>
        <linearGradient id={`${id}-glint`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <path d={badge} />
        </clipPath>
      </defs>

      {/* badge */}
      <path className="logo-badge" d={badge} fill={`url(#${id}-fill)`} />
      <path className="logo-badge-edge" d={badge} fill="none" stroke={`url(#${id}-red)`} strokeWidth="2" pathLength="100" />

      {/* speed lines */}
      <g className="logo-speed" strokeLinecap="round">
        <line x1="6" y1="17" x2="20" y2="17" stroke="#ff2d3a" strokeWidth="2.4" />
        <line x1="2" y1="24" x2="18" y2="24" stroke="#fff" strokeWidth="2.4" />
        <line x1="4" y1="31" x2="16" y2="31" stroke="#ff2d3a" strokeWidth="2.4" />
      </g>

      {/* the "D" track, slanted to match the italic type */}
      <g clipPath={`url(#${id}-clip)`}>
        <g transform="translate(6 0) skewX(-12)">
          <path
            className="logo-d"
            fillRule="evenodd"
            fill={`url(#${id}-red)`}
            d="M26 10 H41 A14 14 0 0 1 41 38 H26 Z M33 17 H40 A7 7 0 0 1 40 31 H33 Z"
          />
          <path className="logo-lane" d="M29.5 34.5 V13.5 H41 A10.5 10.5 0 0 1 41 34.5 Z" fill="none" stroke="#fff" strokeWidth="1.4" strokeDasharray="3 3" />
        </g>
        <rect className="logo-glint" x="-30" y="0" width="22" height="48" fill={`url(#${id}-glint)`} transform="skewX(-20)" />
      </g>
    </svg>
  )
}

// The logo with the name. A click opens the homepage.
export function Logo({ to = '/', tagline = false }: { to?: string; tagline?: boolean }) {
  return (
    <Link to={to} className="logo" aria-label="DriveEase home">
      <LogoMark />
      <span className="logo-text">
        <span className="logo-word">
          Drive<span className="logo-accent">Ease</span>
        </span>
        {tagline && <span className="logo-tagline">Car rental</span>}
      </span>
    </Link>
  )
}
