import { describe, expect, it } from 'vitest'
import { fullName } from '../auth/authValidation.js'

describe('the full name rule', () => {
  it.each(['Sara Haddad', 'Ali', 'محمد قدورة', 'José Núñez', '  Sara Haddad  '])('accepts "%s"', (name) => {
    expect(fullName.parse(name)).toBe(name.trim())
  })

  it.each(['Sara123', 'Sara_Haddad', 'Sara@Haddad', "O'Neil", 'Al-Khatib', '12345', 'Sara <b>', '😀😀'])(
    'refuses "%s"',
    (name) => {
      expect(fullName.safeParse(name).error?.issues[0].message).toBe('Full name can only have letters and spaces.')
    },
  )

  it.each(['', '   ', 'A'])('refuses the short name "%s"', (name) => {
    expect(fullName.safeParse(name).success).toBe(false)
  })
})
