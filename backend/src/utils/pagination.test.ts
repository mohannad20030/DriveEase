import { describe, expect, it } from 'vitest'
import { MAX_PAGE_SIZE, paginationQuery, toOffset, toPaginated } from './pagination.js'

describe('toOffset', () => {
  it('skips nothing on the first page', () => {
    expect(toOffset(1, 9)).toBe(0)
  })

  it('skips one full page for every page before the current one', () => {
    expect(toOffset(2, 9)).toBe(9)
    expect(toOffset(3, 10)).toBe(20)
  })
})

describe('toPaginated', () => {
  it('works out the number of pages, rounding up', () => {
    expect(toPaginated([], 16, 1, 9).totalPages).toBe(2)
    expect(toPaginated([], 18, 1, 9).totalPages).toBe(2)
    expect(toPaginated([], 19, 1, 9).totalPages).toBe(3)
  })

  it('reports one page when there is nothing to show', () => {
    expect(toPaginated([], 0, 1, 9)).toEqual({ data: [], page: 1, limit: 9, total: 0, totalPages: 1 })
  })

  it('keeps the data, page, limit and total it is given', () => {
    expect(toPaginated(['a', 'b'], 11, 2, 9)).toEqual({ data: ['a', 'b'], page: 2, limit: 9, total: 11, totalPages: 2 })
  })
})

describe('paginationQuery', () => {
  const schema = paginationQuery(9)

  it('uses page 1 and the default page size when nothing is sent', () => {
    expect(schema.parse({})).toEqual({ page: 1, limit: 9 })
  })

  it('turns the text from the URL into numbers', () => {
    expect(schema.parse({ page: '3', limit: '20' })).toEqual({ page: 3, limit: 20 })
  })

  it.each([
    ['page 0', { page: '0' }],
    ['a negative page', { page: '-1' }],
    ['a page that is not a number', { page: 'abc' }],
    ['a decimal page', { page: '1.5' }],
    ['limit 0', { limit: '0' }],
    ['a limit above the maximum', { limit: String(MAX_PAGE_SIZE + 1) }],
  ])('rejects %s', (_name, input) => {
    expect(schema.safeParse(input).success).toBe(false)
  })

  it(`accepts the maximum page size of ${MAX_PAGE_SIZE}`, () => {
    expect(schema.parse({ limit: String(MAX_PAGE_SIZE) }).limit).toBe(MAX_PAGE_SIZE)
  })
})
