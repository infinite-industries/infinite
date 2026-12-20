import { shallowMount } from '@vue/test-utils'
import EventDateTimesVenuesEditor from '../components/EventDateTimesVenuesEditor.vue'
import DateTimeVenueEditor from '../components/DateTimeVenueEditor.vue'

const confirmedEntry = {
  optional_title: '',
  start_time: '2026-12-18T01:00:00.000Z',
  end_time: '2026-12-18T04:00:00.000Z',
  timezone: 'US/Eastern',
  venue_id: 'v1'
}

const openEntry = (key, overrides = {}) => ({
  key, date: '2026-12-17', start: '20:00', end: null, timezone: 'US/Eastern', venue_id: null, ...overrides
})

function mountEditor(props = {}) {
  return shallowMount(EventDateTimesVenuesEditor, {
    props: { eventCategory: 'other', venues: [], ...props }
  })
}

const editors = (wrapper) => wrapper.findAllComponents(DateTimeVenueEditor)

describe('EventDateTimesVenuesEditor', () => {
  describe('without open entries', () => {
    it('shows one blank draft when there are no entries', () => {
      const wrapper = mountEditor()
      expect(editors(wrapper)).toHaveLength(1)
      expect(editors(wrapper)[0].props('editMode')).toBe(true)
      expect(wrapper.find('.add-date-btn').exists()).toBe(false)
    })

    it('shows confirmed rows and Add Date once there are entries', () => {
      const wrapper = mountEditor({ modelValue: [{ ...confirmedEntry }] })
      expect(editors(wrapper)).toHaveLength(1)
      expect(editors(wrapper)[0].props('editMode')).toBe(false)
      expect(wrapper.find('.add-date-btn').exists()).toBe(true)
    })
  })

  describe('with open entries', () => {
    it('shows an open editor per entry, below the confirmed rows', () => {
      const open = [openEntry('prefill-1'), openEntry('prefill-2', { date: null })]
      const wrapper = mountEditor({ modelValue: [{ ...confirmedEntry }], openEntries: open })

      const all = editors(wrapper)
      expect(all).toHaveLength(3)
      expect(all.map((editor) => editor.props('editMode'))).toEqual([false, true, true])
      expect(all[1].props('modelValue')).toEqual(open[0])
      expect(all[2].props('modelValue')).toEqual(open[1])
    })

    it('hides the blank draft and Add Date', () => {
      const wrapper = mountEditor({ openEntries: [openEntry('prefill-0')] })
      expect(editors(wrapper)).toHaveLength(1)
      expect(wrapper.find('.add-date-btn').exists()).toBe(false)
    })

    it('moves a confirmed open entry into the list', async () => {
      const open = [openEntry('prefill-0'), openEntry('prefill-1')]
      const wrapper = mountEditor({ openEntries: open })

      await editors(wrapper)[0].vm.$emit('change', { ...confirmedEntry })

      expect(wrapper.emitted('update:modelValue').at(-1)[0]).toEqual([confirmedEntry])
      expect(wrapper.emitted('update:openEntries')).toEqual([[[open[1]]]])
    })

    it('ignores change events without both times', async () => {
      const wrapper = mountEditor({ openEntries: [openEntry('prefill-0')] })

      // native input change events bubble up the same listener
      await editors(wrapper)[0].vm.$emit('change', new Event('change'))

      expect(wrapper.emitted('update:modelValue')).toBeUndefined()
      expect(wrapper.emitted('update:openEntries')).toBeUndefined()
    })

    it('removes an open entry on cancel', async () => {
      const open = [openEntry('prefill-0'), openEntry('prefill-1')]
      const wrapper = mountEditor({ openEntries: open })

      await editors(wrapper)[1].vm.$emit('cancel')

      expect(wrapper.emitted('update:openEntries')).toEqual([[[open[0]]]])
      expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    })
  })
})
