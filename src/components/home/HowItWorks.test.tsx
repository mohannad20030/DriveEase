import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { animateCar } from './carAnimation'
import { findClosestPhoto, photoUrl } from './carPhotos'
import HowItWorks from './HowItWorks'

vi.mock('./carAnimation', () => ({ animateCar: vi.fn() }))

const stopAnimation = vi.fn()

function allowAnimation(isAllowed: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches: isAllowed }))
}

beforeEach(() => {
  vi.mocked(animateCar).mockReturnValue(stopAnimation)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('shows one photo and a list for people who turned animations off', () => {
  allowAnimation(false)
  const { container } = render(<HowItWorks />)
  const titles = screen.getAllByRole('heading', { level: 3 }).map((title) => title.textContent)
  expect(titles).toEqual(['Register', 'Get verified', 'Request your cars', 'Drive'])
  expect(container.querySelector('img')?.getAttribute('src')).toBe('/car-photos/large/000.webp')
  expect(animateCar).not.toHaveBeenCalled()
})

it('starts the animation, and stops it when the user leaves the page', () => {
  allowAnimation(true)
  const { unmount } = render(<HowItWorks />)
  expect(animateCar).toHaveBeenCalledOnce()

  unmount()
  expect(stopAnimation).toHaveBeenCalledOnce()
})

it('gives phones the small photos', () => {
  vi.stubGlobal('innerWidth', 390)
  expect(photoUrl(7)).toBe('/car-photos/small/007.webp')
})

it('uses the closest photo that is already downloaded', () => {
  const photos: HTMLImageElement[] = []
  expect(findClosestPhoto(photos, 5)).toBeUndefined()

  photos[0] = new Image()
  photos[4] = new Image()
  expect(findClosestPhoto(photos, 5)).toBe(photos[4])
  expect(findClosestPhoto(photos, 3)).toBe(photos[0])
})
