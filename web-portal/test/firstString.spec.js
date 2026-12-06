import { routerHelpers } from '../helpers/routerHelpers.js'

describe('firstString', () => {
  it('handles strings, arrays and other values', () => {
    expect(routerHelpers('a')).toBe('a')
    expect(routerHelpers(['a', 'b'])).toBe('a')
    expect(routerHelpers([])).toBeUndefined()
    expect(routerHelpers(null)).toBeUndefined()
    expect(routerHelpers(5)).toBeUndefined()
  })
})
