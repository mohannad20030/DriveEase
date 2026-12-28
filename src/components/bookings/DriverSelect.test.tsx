import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import DriverSelect from './DriverSelect'

const RAMI = { userId: 1, fullName: 'Rami Khoury', isVerified: true }
const OMAR = { userId: 2, fullName: 'Omar Saad', isVerified: true }

// Shows the driver list of a company that belongs to Rami.
function showDrivers(drivers: (typeof RAMI)[], selected: number[] = []) {
  const onChange = vi.fn()
  render(
    <MemoryRouter>
      <DriverSelect drivers={drivers} ownerId={RAMI.userId} selected={selected} onChange={onChange} />
    </MemoryRouter>,
  )
  return onChange
}

afterEach(cleanup)

it('allows only one driver: choosing the owner replaces the member', () => {
  const onChange = showDrivers([OMAR, RAMI], [OMAR.userId])

  fireEvent.click(screen.getByLabelText('I will drive (Rami Khoury)'))

  expect(onChange).toHaveBeenCalledWith([RAMI.userId])
})

it('asks the owner for their documents before they can drive', () => {
  showDrivers([{ ...RAMI, isVerified: false }])

  expect(screen.getByRole('radio')).toHaveProperty('disabled', true)
  expect(screen.getByRole('link', { name: 'Driver documents' }).getAttribute('href')).toBe('/dashboard/documents')
})
