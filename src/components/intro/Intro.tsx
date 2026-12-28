import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { LogoMark } from '../layout/Logo'
import CityScene from './CityScene'
import './Intro.css'

type Step = 'city' | 'logo' | 'doors' | 'done'

const INTRO_SEEN_KEY = 'driveease_intro_seen'

const NEXT_STEP: Record<Exclude<Step, 'done'>, { step: Step; waitMs: number }> = {
  city: { step: 'logo', waitMs: 1900 },
  logo: { step: 'doors', waitMs: 2300 },
  doors: { step: 'done', waitMs: 1300 },
}

// Shows the intro only on the homepage, once per visit, and not if the user turned animations off.
function shouldShowIntro(pathname: string) {
  const isHomePage = pathname === '/'
  const alreadySeen = sessionStorage.getItem(INTRO_SEEN_KEY) !== null
  const prefersNoAnimation = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  return isHomePage && !alreadySeen && !prefersNoAnimation
}

// The intro: the city, then the logo, then the doors that open.
export default function Intro() {
  const { pathname } = useLocation()
  const [step, setStep] = useState<Step>(() => (shouldShowIntro(pathname) ? 'city' : 'done'))

  useEffect(() => {
    if (step === 'done') return
    sessionStorage.setItem(INTRO_SEEN_KEY, 'yes')
    const next = NEXT_STEP[step]
    const timer = setTimeout(() => setStep(next.step), next.waitMs)
    return () => clearTimeout(timer)
  }, [step])

  if (step === 'done') return null

  return (
    <div className={`intro intro-step-${step}`}>
      <div className="intro-door intro-door-left" />
      <div className="intro-door intro-door-right" />

      <div className="intro-scene">
        <CityScene />
        {step !== 'city' && (
          <div className="intro-brand">
            <LogoMark size={190} />
            <p className="intro-name">
              Drive<span>Ease</span>
            </p>
            <p className="intro-slogan">Your car. Your dates. Your way.</p>
          </div>
        )}
      </div>

      {step !== 'doors' && (
        <button type="button" className="intro-skip" onClick={() => setStep('doors')}>
          Skip
        </button>
      )}
    </div>
  )
}
