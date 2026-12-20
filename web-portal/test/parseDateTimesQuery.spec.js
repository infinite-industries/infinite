import { parseDateTimesQuery, MAX_DATE_TIMES } from '@/helpers/event-prefill/parseDateTimesQuery'

const VENUES = [
  { id: 'v1', name: 'The Burl' },
  { id: 'v2', name: 'Douglass Park' }
]

const OPTIONS = {
  venues: VENUES,
  timezoneOptions: ['US/Eastern', 'US/Central'],
  timezoneDefault: 'US/Eastern',
  now: new Date('2026-12-10T12:00:00Z')
}

const parse = (entries, options = {}) => parseDateTimesQuery(
  { date_times: typeof entries === 'string' ? entries : JSON.stringify(entries) },
  { ...OPTIONS, ...options }
)

const complete = (overrides = {}) => ({
  date: '2026-12-17', start: '20:00', end: '23:00', venue_id: 'v1', ...overrides
})

describe('parseDateTimesQuery', () => {
  let warn

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    warn.mockRestore()
  })

  it('does nothing without a date_times param', () => {
    expect(parseDateTimesQuery({ title: 'Foo' }, OPTIONS)).toEqual({ overrides: {}, openEntries: [] })
    expect(parseDateTimesQuery(undefined, OPTIONS)).toEqual({ overrides: {}, openEntries: [] })
    expect(warn).not.toHaveBeenCalled()
  })

  describe('complete entries', () => {
    it('become confirmed rows in UTC, with the venue and category set', () => {
      expect(parse([complete()], { category: 'gallery-show' })).toEqual({
        overrides: {
          date_times: [{
            optional_title: '',
            start_time: '2026-12-18T01:00:00.000Z',
            end_time: '2026-12-18T04:00:00.000Z',
            timezone: 'US/Eastern',
            venue_id: 'v1'
          }],
          venue_id: 'v1'
        },
        openEntries: []
      })
      expect(warn).not.toHaveBeenCalled()
    })

    it('converts across a DST change', () => {
      const { overrides } = parse([
        complete({ date: '2027-03-13' }),
        complete({ date: '2027-03-14' })
      ])
      expect(overrides.date_times.map((entry) => entry.start_time)).toEqual([
        '2027-03-14T01:00:00.000Z',
        '2027-03-15T00:00:00.000Z'
      ])
    })

    it('uses the given timezone', () => {
      const { overrides } = parse([complete({ timezone: 'US/Central' })])
      expect(overrides.date_times[0]).toMatchObject({
        start_time: '2026-12-18T02:00:00.000Z',
        timezone: 'US/Central'
      })
    })

    it('accepts single-digit hours', () => {
      const { overrides } = parse([complete({ start: '9:30', end: '11:00' })])
      expect(overrides.date_times[0].start_time).toBe('2026-12-17T14:30:00.000Z')
    })

    it.each([
      ['23:00', '00:00', '2026-12-18T05:00:00.000Z'],
      ['20:00', '02:00', '2026-12-18T07:00:00.000Z']
    ])('ends a %s start with a %s end on the next day', (start, end, endTime) => {
      const { overrides } = parse([complete({ start, end })])
      expect(overrides.date_times[0].end_time).toBe(endTime)
    })

    it('allows an entry dated today', () => {
      expect(parse([complete({ date: '2026-12-10' })]).overrides.date_times).toHaveLength(1)
    })
  })

  describe('open entries', () => {
    it('keep what was given and leave the rest empty', () => {
      expect(parse([{ date: '2026-12-17', start: '20:00', venue_name: 'The Burl' }])).toEqual({
        overrides: { category: 'other', venue_id: 'v1' },
        openEntries: [{
          key: 'prefill-0', date: '2026-12-17', start: '20:00', end: null, timezone: 'US/Eastern', venue_id: 'v1'
        }]
      })
      expect(warn).not.toHaveBeenCalled()
    })

    it('leave a missing date empty', () => {
      expect(parse([{ start: '20:00', end: '23:00', venue_id: 'v1' }]).openEntries[0])
        .toMatchObject({ date: null, start: '20:00', end: '23:00' })
    })

    it('are used when no venue matches', () => {
      const { overrides, openEntries } = parse([complete({ venue_id: undefined, venue_name: 'Nowhere' })])
      expect(overrides.date_times).toBeUndefined()
      expect(overrides.venue_id).toBeUndefined()
      expect(openEntries[0]).toMatchObject({ date: '2026-12-17', end: '23:00', venue_id: null })
      expect(warn).toHaveBeenCalledWith('[prefill] ignoring "date_times[0].venue_name": no active venue with that name')
    })

    it('split from complete entries, keeping their order and keys', () => {
      const { overrides, openEntries } = parse([complete(), { date: '2026-12-18' }, complete({ date: '2026-12-19' })])
      expect(overrides.date_times).toHaveLength(2)
      expect(openEntries.map((entry) => entry.key)).toEqual(['prefill-1'])
    })
  })

  describe('end before start', () => {
    it.each([
      ['10:00', '02:00'],
      ['20:00', '20:00'],
      ['09:00', '08:00']
    ])('drops only the end of %s to %s', (start, end) => {
      const { overrides, openEntries } = parse([complete({ start, end })])
      expect(overrides.date_times).toBeUndefined()
      expect(openEntries[0]).toMatchObject({ start, end: null, venue_id: 'v1' })
      expect(warn).toHaveBeenCalledWith('[prefill] ignoring "date_times[0].end": not after the start time')
    })
  })

  describe('invalid values', () => {
    it('drops invalid fields one at a time', () => {
      const { openEntries } = parse([complete({ date: '2026-02-30', start: '25:00', end: 7 })])
      expect(openEntries[0]).toMatchObject({ date: null, start: null, end: null, venue_id: 'v1' })
      expect(warn).toHaveBeenCalledTimes(3)
    })

    it('drops an entry with a timezone that is not an option', () => {
      const { overrides } = parse([complete({ timezone: 'America/New_York' }), complete({ date: '2026-12-18' })])
      expect(overrides.date_times).toHaveLength(1)
      expect(warn).toHaveBeenCalledWith(
        '[prefill] ignoring "date_times[0]": timezone must be one of US/Eastern, US/Central'
      )
    })

    it('drops an entry dated in the past', () => {
      expect(parse([complete({ date: '2026-12-09' })])).toEqual({ overrides: {}, openEntries: [] })
      expect(warn).toHaveBeenCalledWith('[prefill] ignoring "date_times[0]": date is in the past')
    })

    it('judges the past in the entry timezone', () => {
      // 03:00 UTC on the 11th is still the 10th in US/Eastern
      const now = new Date('2026-12-11T03:00:00Z')
      expect(parse([complete({ date: '2026-12-10' })], { now }).overrides.date_times).toHaveLength(1)
    })

    it('drops entries that are not objects or have nothing usable', () => {
      const { overrides } = parse(['x', null, [], {}, { venue_name: 'Nowhere' }, complete()])
      expect(overrides.date_times).toHaveLength(1)
      expect(warn).toHaveBeenCalledWith('[prefill] ignoring "date_times[0]": not an object')
      expect(warn).toHaveBeenCalledWith('[prefill] ignoring "date_times[3]": nothing usable in the entry')
    })

    it.each([
      ['not valid JSON', '[{'],
      ['not a JSON array', '{"date": "2026-12-17"}']
    ])('drops the whole param when it is %s', (reason, raw) => {
      expect(parse(raw)).toEqual({ overrides: {}, openEntries: [] })
      expect(warn).toHaveBeenCalledWith(`[prefill] ignoring "date_times": ${reason}`)
    })

    it('drops a bare date_times param', () => {
      expect(parseDateTimesQuery({ date_times: null }, OPTIONS)).toEqual({ overrides: {}, openEntries: [] })
      expect(warn).toHaveBeenCalledWith('[prefill] ignoring "date_times": not a string')
    })

    it(`keeps only the first ${MAX_DATE_TIMES} entries`, () => {
      const entries = Array.from({ length: MAX_DATE_TIMES + 5 }, () => complete())
      expect(parse(entries).overrides.date_times).toHaveLength(MAX_DATE_TIMES)
      expect(warn).toHaveBeenCalledTimes(1)
    })
  })

  describe('venues', () => {
    it('matches venue_id first', () => {
      expect(parse([complete({ venue_id: 'v2', venue_name: 'The Burl' })]).overrides.venue_id).toBe('v2')
    })

    it('matches venue_name ignoring case', () => {
      expect(parse([complete({ venue_id: undefined, venue_name: ' the burl ' })]).overrides.venue_id).toBe('v1')
    })

    it('falls back to venue_name for an unknown venue_id', () => {
      expect(parse([complete({ venue_id: 'gone', venue_name: 'Douglass Park' })]).overrides.venue_id).toBe('v2')
      expect(warn).toHaveBeenCalledWith('[prefill] ignoring "date_times[0].venue_id": not an active venue')
    })

    it('sets the top-level venue from the first entry that has one', () => {
      const { overrides } = parse([{ date: '2026-12-17' }, { date: '2026-12-18', venue_name: 'Douglass Park' }, complete()])
      expect(overrides.venue_id).toBe('v2')
    })
  })

  describe('category', () => {
    it('defaults to other when none was given', () => {
      expect(parse([complete()]).overrides.category).toBe('other')
    })

    it('keeps a given category, including other with text', () => {
      expect(parse([complete()], { category: 'other:Poetry' }).overrides.category).toBeUndefined()
      expect(parse([complete()], { category: 'multi-day-event' }).overrides.category).toBeUndefined()
    })

    it('does not default when every entry was dropped', () => {
      expect(parse([complete({ date: '2020-01-01' })]).overrides.category).toBeUndefined()
    })

    it('ignores date_times for an online resource', () => {
      expect(parse([complete()], { category: 'online-resource' })).toEqual({ overrides: {}, openEntries: [] })
      expect(warn).toHaveBeenCalledWith('[prefill] ignoring "date_times": online resources have no dates')
    })

    it.each(['single-day-event', 'call-for-entry'])('keeps only the first entry for %s', (category) => {
      const { overrides, openEntries } = parse([{ date: '2026-12-17' }, complete()], { category })
      expect(overrides.date_times).toBeUndefined()
      expect(openEntries.map((entry) => entry.key)).toEqual(['prefill-0'])
      expect(warn).toHaveBeenCalledTimes(1)
    })
  })
})
