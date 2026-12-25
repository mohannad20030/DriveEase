import { afterEach, describe, expect, it, vi } from 'vitest'
import { getEligibleDrivers } from './companyApi'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('getEligibleDrivers', () => {
  it('takes the list of drivers out of the answer of the backend', async () => {
    const drivers = [{ userId: 2, fullName: 'Sara Haddad', isVerified: true }]
    vi.stubGlobal('fetch', async () => Response.json({ drivers }))

    expect(await getEligibleDrivers()).toEqual(drivers)
  })
})
