import { mount } from '@vue/test-utils'
import DateTimeVenueEditor from '../components/DateTimeVenueEditor.vue'
import DateTimePicker from '../components/DateTimePicker.vue'

function mountEditor(props) {
  return mount(DateTimeVenueEditor, {
    props: { venues: [{ id: 'v1', name: 'The Burl', address: '' }], ...props },
    global: {
      stubs: { 'date-picker': true, 'venue-picker': true },
      mocks: {
        $config: { public: { timezoneDefault: 'US/Eastern', timezoneOptions: 'US/Eastern,US/Central' } }
      }
    }
  })
}

const pickerData = (wrapper) => {
  const { picker, start_hour, start_minute, start_ampm, end_hour, end_minute, end_ampm, event_timezone } =
    wrapper.findComponent(DateTimePicker).vm.$data
  return { picker, start_hour, start_minute, start_ampm, end_hour, end_minute, end_ampm, event_timezone }
}

describe('DateTimeVenueEditor', () => {
  it('opens a prefilled entry with only the values it has', async () => {
    const wrapper = mountEditor({
      editMode: true,
      modelValue: { key: 'prefill-0', date: '2026-12-17', start: '23:00', end: null, timezone: 'US/Central', venue_id: 'v1' }
    })
    await wrapper.vm.$nextTick()

    expect(pickerData(wrapper)).toEqual({
      picker: '2026-12-17',
      start_hour: '11',
      start_minute: '00',
      start_ampm: 'pm',
      end_hour: '',
      end_minute: '00',
      end_ampm: 'pm',
      event_timezone: 'US/Central'
    })
  })

  it('leaves the date empty when the entry has none', async () => {
    const wrapper = mountEditor({
      editMode: true,
      modelValue: { key: 'prefill-0', date: null, start: '09:30', end: '11:00', timezone: 'US/Eastern', venue_id: null }
    })
    await wrapper.vm.$nextTick()

    expect(pickerData(wrapper)).toMatchObject({
      picker: null,
      start_hour: '09',
      start_minute: '30',
      start_ampm: 'am',
      end_hour: '11',
      end_ampm: 'am'
    })
  })

  it('keeps the usual defaults for a blank draft', async () => {
    const wrapper = mountEditor({ editMode: true, modelValue: {} })
    await wrapper.vm.$nextTick()

    expect(pickerData(wrapper)).toMatchObject({ start_hour: '', end_hour: '', event_timezone: 'US/Eastern' })
    expect(pickerData(wrapper).picker).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
