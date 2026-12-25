import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Intro from './Intro'

function openWebsite(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Intro />
    </MemoryRouter>,
  )
}

function wait(milliseconds: number) {
  act(() => vi.advanceTimersByTime(milliseconds))
}

describe('Intro', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    sessionStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('shows the city, then the logo, then the website', () => {
    openWebsite('/')
    expect(screen.queryByText(/Your car/)).toBeNull()

    wait(1900)
    expect(screen.getByText(/Your car/)).toBeTruthy()

    wait(2300)
    wait(1300)
    expect(screen.queryByText(/Your car/)).toBeNull()
  })

  it('closes early with the Skip button', () => {
    openWebsite('/')

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    wait(1300)

    expect(document.querySelector('.intro')).toBeNull()
  })

  it('plays only once in a browser tab', () => {
    openWebsite('/')
    cleanup()

    openWebsite('/')

    expect(document.querySelector('.intro')).toBeNull()
  })

  it('does not play on other pages', () => {
    openWebsite('/cars')

    expect(document.querySelector('.intro')).toBeNull()
  })
})
