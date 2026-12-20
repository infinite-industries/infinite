/**
 * parseDateTimesQuery
 *
 * Turns the `date_times` query param into prefilled date/time/venue entries
 * for the submission form. A poster rarely gives every detail, so entries
 * the form can't complete on its own come back as "open entries", which the
 * form shows as open editors for the user to finish.
 *
 * `date_times` is a URL-encoded JSON array (at most MAX_DATE_TIMES entries):
 *
 *   [{ "date": "2026-12-17", "start": "20:00", "end": "23:00",
 *      "timezone": "US/Eastern", "venue_id": "<uuid>", "venue_name": "The Burl" }]
 *
 * - Every field is optional. `date` is YYYY-MM-DD; `start` and `end` are
 *   24-hour H:mm or HH:mm, local wall time in `timezone`.
 * - A pm start with an am end means the end is the next day, the same rule
 *   as the date picker. Any other end at or before the start is dropped.
 * - `timezone` must be one of the configured options (default when missing);
 *   any other value drops the entry.
 * - The venue is `venue_id` if it's an active venue, else an exact,
 *   case-insensitive `venue_name` match, else empty.
 * - Entries dated before today are dropped. Invalid fields are dropped one
 *   at a time; the rest of the entry is kept. Every drop logs a warning.
 * - With `online-resource`, `date_times` is ignored. With no category, the
 *   category becomes `other` so the date editor shows. Single-day categories
 *   keep only the first entry.
 * - An entry with date, start, end and venue becomes a confirmed
 *   `date_times` row (times in UTC); anything else becomes an open entry.
 *   The event's top-level `venue_id` comes from the first entry with a venue.
 */

import momenttz from 'moment-timezone'
import { firstString } from '@/helpers/routerHelpers'

export const MAX_DATE_TIMES = 50
export const SINGLE_DAY_CATEGORIES = ['single-day-event', 'call-for-entry']

const PARAM = 'date_times'
const NOON = 12 * 60

/**
 * @param {Record<string, unknown> | null | undefined} query e.g. `useRoute().query`
 * @param {object} options
 * @param {string} [options.category] the prefilled category (may be `other:<text>`)
 * @param {Array<{ id: string, name: string }>} [options.venues] active venues
 * @param {string[]} options.timezoneOptions
 * @param {string} options.timezoneDefault
 * @param {Date} [options.now]
 * @returns {{
 *   overrides: { date_times?: object[], venue_id?: string, category?: string },
 *   openEntries: Array<{ key: string, date: string|null, start: string|null, end: string|null, timezone: string, venue_id: string|null }>
 * }}
 */
export function parseDateTimesQuery(query, {
  category = '',
  venues = [],
  timezoneOptions,
  timezoneDefault,
  now = new Date()
}) {
  const result = { overrides: {}, openEntries: [] }
  if (!query || typeof query !== 'object' || !Object.prototype.hasOwnProperty.call(query, PARAM)) {
    return result
  }

  const baseCategory = (category || '').split(':')[0]
  if (baseCategory === 'online-resource') {
    warn(PARAM, 'online resources have no dates')
    return result
  }

  const rawEntries = parseJsonArray(firstString(query[PARAM]))
  if (!rawEntries) return result

  if (rawEntries.length > MAX_DATE_TIMES) {
    warn(PARAM, `more than ${MAX_DATE_TIMES} entries, keeping the first ${MAX_DATE_TIMES}`)
  }

  const context = { venues: venues || [], timezoneOptions, timezoneDefault, now }
  let entries = rawEntries
    .slice(0, MAX_DATE_TIMES)
    .map((raw, index) => parseEntry(raw, index, context))
    .filter(Boolean)

  if (SINGLE_DAY_CATEGORIES.includes(baseCategory) && entries.length > 1) {
    warn(PARAM, `"${baseCategory}" has a single date, keeping only the first entry`)
    entries = entries.slice(0, 1)
  }

  if (entries.length === 0) return result

  if (!baseCategory) result.overrides.category = 'other'

  const firstVenueId = entries.find((entry) => entry.venue_id)?.venue_id
  if (firstVenueId) result.overrides.venue_id = firstVenueId

  const confirmed = entries.filter(isComplete).map(toConfirmedEntry)
  if (confirmed.length) result.overrides.date_times = confirmed
  result.openEntries = entries.filter((entry) => !isComplete(entry))

  return result
}

function parseJsonArray(raw) {
  if (raw === undefined) {
    warn(PARAM, 'not a string')
    return null
  }

  let value
  try {
    value = JSON.parse(raw)
  } catch {
    warn(PARAM, 'not valid JSON')
    return null
  }

  if (!Array.isArray(value)) {
    warn(PARAM, 'not a JSON array')
    return null
  }
  return value
}

/** Returns the parsed entry, or null when the whole entry is dropped. */
function parseEntry(raw, index, { venues, timezoneOptions, timezoneDefault, now }) {
  const name = `${PARAM}[${index}]`
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    warn(name, 'not an object')
    return null
  }

  let timezone = timezoneDefault
  if (raw.timezone !== undefined) {
    if (!timezoneOptions.includes(raw.timezone)) {
      warn(name, `timezone must be one of ${timezoneOptions.join(', ')}`)
      return null
    }
    timezone = raw.timezone
  }

  const date = parseField(raw, 'date', name, parseDate)
  if (date && date < momenttz.tz(now, timezone).format('YYYY-MM-DD')) {
    warn(name, 'date is in the past')
    return null
  }

  const start = parseField(raw, 'start', name, parseTime)
  let end = parseField(raw, 'end', name, parseTime)
  if (start && end && !endsAfterStart(start, end)) {
    warn(`${name}.end`, 'not after the start time')
    end = null
  }

  const venue_id = resolveVenue(raw, name, venues)

  if (!date && !start && !end && !venue_id) {
    warn(name, 'nothing usable in the entry')
    return null
  }

  return { key: `prefill-${index}`, date, start, end, timezone, venue_id }
}

/** Runs `parse` on a string field; missing gives null, invalid warns and gives null. */
function parseField(raw, field, name, parse) {
  const value = raw[field]
  if (value === undefined || value === null) return null

  const parsed = typeof value === 'string' ? parse(value.trim()) : null
  if (parsed === null) warn(`${name}.${field}`, `invalid value ${JSON.stringify(value)}`)
  return parsed
}

function parseDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && momenttz(value, 'YYYY-MM-DD', true).isValid()
    ? value
    : null
}

/** Normalizes H:mm / HH:mm to HH:mm. */
function parseTime(value) {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value)
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : null
}

function minutesOf(time) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

// the date picker's rule: a pm start with an am end ends the next day
function endsNextDay(start, end) {
  return minutesOf(start) >= NOON && minutesOf(end) < NOON
}

function endsAfterStart(start, end) {
  return endsNextDay(start, end) || minutesOf(end) > minutesOf(start)
}

function resolveVenue(raw, name, venues) {
  const { venue_id: id, venue_name: venueName } = raw

  if (id !== undefined && id !== null) {
    const byId = venues.find((venue) => String(venue.id) === String(id))
    if (byId) return byId.id
    warn(`${name}.venue_id`, 'not an active venue')
  }

  if (typeof venueName === 'string' && venueName.trim()) {
    const wanted = venueName.trim().toLowerCase()
    const byName = venues.find((venue) => venue.name?.trim().toLowerCase() === wanted)
    if (byName) return byName.id
    warn(`${name}.venue_name`, 'no active venue with that name')
  }

  return null
}

function isComplete(entry) {
  return Boolean(entry.date && entry.start && entry.end && entry.venue_id)
}

function toConfirmedEntry({ date, start, end, timezone, venue_id }) {
  const startTime = momenttz.tz(`${date} ${start}`, 'YYYY-MM-DD HH:mm', timezone)
  const endTime = momenttz.tz(`${date} ${end}`, 'YYYY-MM-DD HH:mm', timezone)
  if (endsNextDay(start, end)) endTime.add(1, 'day')

  return {
    optional_title: '',
    start_time: startTime.toISOString(),
    end_time: endTime.toISOString(),
    timezone,
    venue_id
  }
}

function warn(name, reason) {
  console.warn(`[prefill] ignoring "${name}": ${reason}`)
}
