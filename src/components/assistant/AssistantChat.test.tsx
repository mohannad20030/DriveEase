import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../api/assistantApi', () => ({ askAssistant: vi.fn() }))

import { askAssistant } from '../../api/assistantApi'
import AssistantChat from './AssistantChat'

const ask = vi.mocked(askAssistant)

function openWebsite(page = '/') {
  render(
    <MemoryRouter initialEntries={[page]}>
      <AssistantChat />
    </MemoryRouter>,
  )
}

async function sendQuestion(question: string) {
  await userEvent.click(screen.getByRole('button', { name: 'Ask AI' }))
  await userEvent.type(screen.getByLabelText('Your question'), question)
  await userEvent.click(screen.getByRole('button', { name: 'Send' }))
}

beforeEach(() => {
  ask.mockReset()
})

afterEach(cleanup)

describe('AssistantChat', () => {
  it('shows the answer with a link to the car', async () => {
    ask.mockResolvedValue('Try the **[Kia Rio](/cars/5)**, $45 per day.')
    openWebsite()

    await sendQuestion('A cheap car?')

    const link = await screen.findByRole('link', { name: 'Kia Rio' })
    expect(link.getAttribute('href')).toBe('/cars/5')
    expect(link.parentElement?.textContent).toBe('Try the Kia Rio, $45 per day.')
    expect(ask).toHaveBeenCalledWith([{ role: 'user', content: 'A cheap car?' }])
  })

  it('shows other links and code as normal text', async () => {
    ask.mockResolvedValue('<b>Hi</b> [click](https://bad.example)')
    openWebsite()

    await sendQuestion('Hi')

    expect(await screen.findByText('<b>Hi</b> [click](https://bad.example)')).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('keeps the question when the assistant is busy', async () => {
    ask.mockRejectedValue(new Error('The assistant is busy right now.'))
    openWebsite()

    await sendQuestion('A cheap car?')

    expect((await screen.findByRole('alert')).textContent).toBe('The assistant is busy right now.')
    expect(screen.getByLabelText<HTMLInputElement>('Your question').value).toBe('A cheap car?')
  })

  it('is hidden on the admin pages', () => {
    openWebsite('/admin/cars')

    expect(screen.queryByRole('button', { name: 'Ask AI' })).toBeNull()
  })
})
