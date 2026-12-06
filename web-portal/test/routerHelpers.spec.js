import { firstString } from '@/helpers/routerHelpers'

describe('firstString', () => {
  it('handles strings, arrays and other values', () => {
    expect(firstString('a')).toBe('a')
    expect(firstString(['a', 'b'])).toBe('a')
    expect(firstString([])).toBeUndefined()
    expect(firstString(null)).toBeUndefined()
    expect(firstString(5)).toBeUndefined()
  })
})
