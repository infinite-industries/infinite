import {
  parsePrefillQuery,
  MAX_TEXT_LENGTH,
  MAX_BRIEF_DESCRIPTION_LENGTH,
  MAX_DESCRIPTION_LENGTH
} from '@/helpers/event-prefill/parsePrefillQuery'
import { mutations } from '@/store/index'
import { getEmptyCalendarEvent } from '@/services/ResourceTemplateService'

// lets a test simulate the server, where DOMPurify has no DOM
const sanitizer = vi.hoisted(() => ({ available: true }))
vi.mock('@/helpers/event-prefill/sanitizeDescription', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, isSanitizerAvailable: () => sanitizer.available && actual.isSanitizerAvailable() }
})

describe('parsePrefillQuery', () => {
  let warn

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    warn.mockRestore()
  })

  describe('parsePrefillQuery', () => {
    it('returns {} for empty / missing input', () => {
      expect(parsePrefillQuery({})).toEqual({})
      expect(parsePrefillQuery(undefined)).toEqual({})
      expect(parsePrefillQuery(null)).toEqual({})
      expect(warn).not.toHaveBeenCalled()
    })

    it('accepts a valid value for each field', () => {
      expect(parsePrefillQuery({
        title: 'Foo',
        brief_description: 'A short thing',
        admission_fee: '$5',
        mode: 'online',
        organizer_contact: 'a@b.co',
      })).toEqual({
        title: 'Foo',
        brief_description: 'A short thing',
        admission_fee: '$5',
        mode: 'online',
        organizer_contact: 'a@b.co',
      })
      expect(warn).not.toHaveBeenCalled()
    })

    it.each(['in-person', 'online', 'hybrid'])('accepts mode %s', (mode) => {
      expect(parsePrefillQuery({ mode })).toEqual({ mode })
    })

    it('trims text values', () => {
      expect(parsePrefillQuery({ title: '  Foo  ', organizer_contact: ' a@b.co ' }))
        .toEqual({ title: 'Foo', organizer_contact: 'a@b.co' })
    })

    it('drops empty and whitespace-only values', () => {
      expect(parsePrefillQuery({ title: '', brief_description: '   ' })).toEqual({})
      expect(warn).toHaveBeenCalledTimes(2)
    })

    it('keeps text at the length cap and drops oversized text', () => {
      const atCap = 'x'.repeat(MAX_TEXT_LENGTH)
      const over = 'x'.repeat(MAX_TEXT_LENGTH + 1)
      expect(parsePrefillQuery({ title: atCap })).toEqual({ title: atCap })
      expect(parsePrefillQuery({ title: over, admission_fee: over })).toEqual({})
      expect(warn).toHaveBeenCalledTimes(2)
    })

    it('allows a longer brief_description, up to its own cap', () => {
      const atCap = 'x'.repeat(MAX_BRIEF_DESCRIPTION_LENGTH)
      const over = 'x'.repeat(MAX_BRIEF_DESCRIPTION_LENGTH + 1)
      expect(MAX_BRIEF_DESCRIPTION_LENGTH).toBe(1500)
      expect(parsePrefillQuery({ brief_description: 'x'.repeat(MAX_TEXT_LENGTH + 1) }))
        .toEqual({ brief_description: 'x'.repeat(MAX_TEXT_LENGTH + 1) })
      expect(parsePrefillQuery({ brief_description: atCap })).toEqual({ brief_description: atCap })
      expect(parsePrefillQuery({ brief_description: over })).toEqual({})
      expect(warn).toHaveBeenCalledTimes(1)
    })

    it('drops an invalid mode', () => {
      expect(parsePrefillQuery({ mode: 'virtual' })).toEqual({})
      expect(parsePrefillQuery({ mode: 'ONLINE' })).toEqual({})
      expect(warn).toHaveBeenCalledTimes(2)
    })

    it('drops an invalid email', () => {
      expect(parsePrefillQuery({ organizer_contact: 'not-an-email' })).toEqual({})
      expect(parsePrefillQuery({ organizer_contact: 'a@b' })).toEqual({})
      expect(warn).toHaveBeenCalledTimes(2)
    })

    it('uses the first string of a repeated param', () => {
      expect(parsePrefillQuery({ title: ['First', 'Second'] })).toEqual({ title: 'First' })
      expect(parsePrefillQuery({ mode: [null, 'hybrid'] })).toEqual({ mode: 'hybrid' })
    })

    it('ignores non-string values', () => {
      // vue-router gives null for a bare `?title`
      expect(parsePrefillQuery({ title: null, mode: [null] })).toEqual({})
      expect(warn).toHaveBeenCalledTimes(2)
    })

    it('drops invalid values one by one and keeps the rest', () => {
      expect(parsePrefillQuery({ title: 'Foo', mode: 'nope', organizer_contact: 'bad' }))
        .toEqual({ title: 'Foo' })
      expect(warn).toHaveBeenCalledTimes(2)
    })
  })

  describe('description', () => {
    afterEach(() => {
      sanitizer.available = true
    })

    it('keeps safe rich text unchanged, without warnings', () => {
      const description = '<h2>Gallery</h2><p><strong>Opening</strong> at <a href="https://example.com">our site</a></p>'
      expect(parsePrefillQuery({ description })).toEqual({ description })
      expect(warn).not.toHaveBeenCalled()
    })

    it.each([
      // HTML allows unquoted attribute values
      ['unquoted attributes', '<img src=x onerror=alert(1)><p onclick="x()">hello</p>'],
      ['quoted attributes', '<img src="x" onerror="alert(1)"><p onclick="x()">hello</p>']
    ])('strips dangerous markup, keeps the rest and warns (%s)', (label, description) => {
      expect(parsePrefillQuery({ description }))
        .toEqual({ description: '<p>hello</p>' })
      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn.mock.calls[0][0]).toMatch(/sanitized "description": removed .*<img>.*onclick attribute/)
    })

    it('drops a description with nothing visible left after sanitizing', () => {
      expect(parsePrefillQuery({ description: '<script>alert(1)</script><img src=x>', title: 'Foo' }))
        .toEqual({ title: 'Foo' })
      expect(warn).toHaveBeenLastCalledWith('[prefill] ignoring "description": nothing left after sanitizing')
    })

    it('drops empty and oversized descriptions', () => {
      expect(MAX_DESCRIPTION_LENGTH).toBe(60000)
      const atCap = 'x'.repeat(MAX_DESCRIPTION_LENGTH)
      expect(parsePrefillQuery({ description: atCap })).toEqual({ description: atCap })
      expect(parsePrefillQuery({ description: '   ' })).toEqual({})
      expect(parsePrefillQuery({ description: atCap + 'x' })).toEqual({})
      expect(warn).toHaveBeenCalledTimes(2)
    })

    it('skips the description silently when there is no DOM (SSR)', () => {
      sanitizer.available = false
      expect(parsePrefillQuery({ description: '<p>hi</p>', title: 'Foo' })).toEqual({ title: 'Foo' })
      expect(warn).not.toHaveBeenCalled()
    })
  })

  describe('CREATE_NEW_EVENT mutation', () => {
    it('creates an empty event when given no overrides', () => {
      const state = {}
      mutations.CREATE_NEW_EVENT(state)
      expect(state.calendar_event).toEqual(getEmptyCalendarEvent())
    })

    it('merges overrides over the empty event', () => {
      const state = {}
      mutations.CREATE_NEW_EVENT(state, { title: 'Foo', mode: 'online' })
      expect(state.calendar_event).toEqual({ ...getEmptyCalendarEvent(), title: 'Foo', mode: 'online' })
    })
  })
})
