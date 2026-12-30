import { useEffect, useRef, useState } from 'react'
import { animateCar } from './carAnimation'
import { findClosestPhoto, loadCarPhotos, photoUrl } from './carPhotos'
import './HowItWorks.css'

const STEPS = [
  ['Register', 'Create your account as an individual or as a company in under a minute.'],
  ['Get verified', 'Upload your ID or passport and both sides of your driving license. We review them quickly.'],
  ['Request your cars', 'Pick one or several cars, choose dates for each, and decide between office pickup or delivery.'],
  ['Drive', 'Once we approve your request, pay online and the keys are yours.'],
]

// Checks if the user did not turn off animations on their device.
function userWantsAnimation(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches ?? false
}

// Draws a photo on the canvas.
function drawPhoto(canvas: HTMLCanvasElement, photo: HTMLImageElement) {
  if (canvas.width !== photo.naturalWidth) {
    canvas.width = photo.naturalWidth
    canvas.height = photo.naturalHeight
  }
  canvas.getContext('2d')?.drawImage(photo, 0, 0)
}

// The four steps, with a car that comes apart and is built again while the user scrolls.
export default function HowItWorks() {
  const sectionRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isAnimated] = useState(userWantsAnimation)

  useEffect(() => {
    const section = sectionRef.current
    const canvas = canvasRef.current
    if (!isAnimated || !section || !canvas) return

    const photos: HTMLImageElement[] = []
    let currentIndex = 0
    let lastPhoto: HTMLImageElement | undefined

    // Shows the photo of this moment. It draws only when the photo is a new one.
    const showPhoto = (index: number) => {
      currentIndex = index
      const photo = findClosestPhoto(photos, index)
      if (!photo || photo === lastPhoto) return
      lastPhoto = photo
      drawPhoto(canvas, photo)
    }

    loadCarPhotos(photos, () => showPhoto(currentIndex)).catch(() => undefined)
    return animateCar(section, showPhoto)
  }, [isAnimated])

  return (
    <section ref={sectionRef} className={`car-story ${isAnimated ? 'animated' : ''}`}>
      <div className="car-story-screen">
        {isAnimated && <canvas ref={canvasRef} className="car-photo" aria-hidden="true" />}

        <div className="section-heading">
          <div>
            <p className="eyebrow">How it works</p>
            <h2>Four steps</h2>
          </div>
        </div>

        {!isAnimated && <img className="car-photo" src={photoUrl(0)} alt="" />}

        <ol className="car-steps">
          {STEPS.map(([title, text], index) => (
            <li key={title} className="car-step">
              <span className="step-number">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>

        <div className="car-progress" aria-hidden="true">
          <div className="car-progress-line" />
        </div>

        <p className="car-credit">
          Car:{' '}
          <a href="https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept" target="_blank" rel="noreferrer">
            Car Concept
          </a>{' '}
          by Eric Chadwick, DGG (
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
            CC BY 4.0
          </a>
          , changed)
        </p>
      </div>
    </section>
  )
}
