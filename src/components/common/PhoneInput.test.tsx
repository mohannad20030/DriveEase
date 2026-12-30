import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, expect, it } from 'vitest'
import PhoneInput from './PhoneInput'

// Shows the phone input, and the text that the form gets.
function TestForm({ savedPhone = '' }: { savedPhone?: string }) {
  const [phone, setPhone] = useState(savedPhone)
  return (
    <>
      <PhoneInput label="Phone" value={phone} onChange={setPhone} />
      <p data-testid="phone">{phone}</p>
    </>
  )
}

const numberInput = () => screen.getByLabelText('Phone') as HTMLInputElement
const countryButton = () => screen.getByRole('button', { name: /^Country code/ })
const fullPhone = () => screen.getByTestId('phone').textContent

afterEach(cleanup)

it('starts with Lebanon and joins the code with the number', async () => {
  render(<TestForm />)
  expect(countryButton().getAttribute('aria-label')).toBe('Country code: Lebanon +961')

  await userEvent.type(numberInput(), '70 123 456')
  expect(fullPhone()).toBe('+96170123456')
})

it('removes the 0 that people write in local numbers', async () => {
  render(<TestForm />)
  await userEvent.type(numberInput(), '03 123 456')
  expect(fullPhone()).toBe('+9613123456')
})

it('searches for a country and chooses it', async () => {
  render(<TestForm />)
  await userEvent.type(numberInput(), '15123456789')
  await userEvent.click(countryButton())
  await userEvent.type(screen.getByLabelText('Search for a country'), 'germ')
  await userEvent.click(screen.getByRole('button', { name: /Germany/ }))

  expect(fullPhone()).toBe('+4915123456789')
  expect(screen.queryByLabelText('Search for a country')).toBeNull()
})

it('chooses the country when the number already has a code', async () => {
  render(<TestForm />)
  await userEvent.click(numberInput())
  await userEvent.paste('+971 50 123 4567')

  expect(countryButton().getAttribute('aria-label')).toContain('United Arab Emirates')
  expect(numberInput().value).toBe('501234567')
  expect(fullPhone()).toBe('+971501234567')
})

it('splits a saved phone', () => {
  render(<TestForm savedPhone="+201001234567" />)
  expect(countryButton().getAttribute('aria-label')).toContain('Egypt')
  expect(numberInput().value).toBe('1001234567')
})

it('sends nothing when the number is empty', async () => {
  render(<TestForm savedPhone="+96170123456" />)
  await userEvent.clear(numberInput())
  expect(fullPhone()).toBe('')
})
