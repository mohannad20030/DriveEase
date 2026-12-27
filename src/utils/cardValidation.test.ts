import { describe, expect, it } from 'vitest'
import { findCardErrors, formatCardNumber, formatExpiry, type CardDetails } from './cardValidation'

const TODAY = new Date(2026, 11, 27)

const GOOD_CARD: CardDetails = {
  number: '4242 4242 4242 4242',
  holderName: 'Sara Haddad',
  expiry: '12/26',
  cvv: '123',
}

describe('card validation', () => {
  it('accepts a correct card, also in its last month', () => {
    expect(findCardErrors(GOOD_CARD, TODAY)).toEqual({})
  })

  it('asks for every field when the form is empty', () => {
    const emptyCard = { number: '', holderName: '', expiry: '', cvv: '' }
    expect(Object.keys(findCardErrors(emptyCard, TODAY))).toEqual(['number', 'holderName', 'expiry', 'cvv'])
  })

  it.each([
    ['a short number', { number: '4242 4242' }, 'number'],
    ['a number with a typing mistake', { number: '4242 4242 4242 4241' }, 'number'],
    ['only zeros', { number: '0000 0000 0000 0000' }, 'number'],
    ['a name with numbers', { holderName: 'Sara 123' }, 'holderName'],
    ['month 13', { expiry: '13/30' }, 'expiry'],
    ['an expired card', { expiry: '11/26' }, 'expiry'],
    ['a short CVV', { cvv: '12' }, 'cvv'],
  ])('refuses %s', (_title, change, wrongField) => {
    const errors = findCardErrors({ ...GOOD_CARD, ...change }, TODAY)
    expect(Object.keys(errors)).toEqual([wrongField])
  })

  it('adds the spaces and the slash while typing', () => {
    expect(formatCardNumber('4242abc42424')).toBe('4242 4242 4')
    expect(formatExpiry('1228')).toBe('12/28')
    expect(formatExpiry('12')).toBe('12')
  })
})
