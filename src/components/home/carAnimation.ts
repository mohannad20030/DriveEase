import { createTimeline, onScroll } from 'animejs'
import { PHOTO_COUNT } from './carPhotos'

const LENGTH = 1000
const TEXT_FADE = 30

// When the text of every step starts and ends. 0 is the top of the section and 1000 is the bottom.
const STEP_TIMES = [
  { start: 210, end: 420 },
  { start: 430, end: 610 },
  { start: 620, end: 800 },
  { start: 810, end: LENGTH },
]

// Connects the animation to the scroll: scrolling down plays it and scrolling up plays it back.
export function animateCar(section: HTMLElement, showPhoto: (index: number) => void): () => void {
  const progressLine = section.querySelector<HTMLElement>('.car-progress-line')!
  const steps = section.querySelectorAll<HTMLElement>('.car-step')
  const current = { photo: 0 }

  const timeline = createTimeline({
    defaults: { ease: 'linear' },
    autoplay: onScroll({ target: section, enter: 'top top', leave: 'bottom bottom', sync: 0.5 }),
    onUpdate: () => showPhoto(Math.round(current.photo)),
  })

  timeline.add(current, { photo: PHOTO_COUNT - 1, duration: LENGTH }, 0)
  timeline.add(progressLine, { scaleX: [0, 1], duration: LENGTH }, 0)

  steps.forEach((step, index) => {
    const { start, end } = STEP_TIMES[index]
    timeline.add(step, { opacity: [0, 1], translateY: [40, 0], duration: TEXT_FADE }, start)
    if (end < LENGTH) {
      timeline.add(step, { opacity: 0, translateY: -40, duration: TEXT_FADE }, end - TEXT_FADE)
    }
  })

  return () => {
    timeline.revert()
  }
}
