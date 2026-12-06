/**
 * Returns the first string for a vue-router query value, or undefined.
 *
 * vue-router parses `?a=x` as `'x'`, `?a=x&a=y` as `['x', 'y']`, and a bare
 * `?a` as `null`, so a query value can be a string, an array, or null.
 * @param {unknown} value
 * @returns {string | undefined}
 */
export function routerHelpers(value) {
  if (Array.isArray(value)) {
    return value.find((v) => typeof v === 'string')
  }
  return typeof value === 'string' ? value : undefined
}
