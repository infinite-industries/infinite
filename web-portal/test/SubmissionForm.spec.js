import { createStore } from 'vuex'
// import moment from 'moment'
import { shallowMount, flushPromises } from '@vue/test-utils'
import SubmissionForm from '../components/SubmissionForm'
import { getEmptyCalendarEvent } from '../services/ResourceTemplateService'

vi.mock('@/services/ImageUploadService')

describe('SubmissionForm component', () => {
  let store = null
  let wrapper = null

  beforeEach(() => {
    store = createStore({
      state: {},
      getters: {
        GetCurrentEvent: () => {
          return getEmptyCalendarEvent()
        }
      }
    })

    wrapper = shallowMount(SubmissionForm, {
      propsData: {
        user_action: 'edit',
        user_role: 'regular'
      },
      global: {
        plugins: [store],
        renderStubDefaultSlot: true,
        stubs: {
          'vue-editor': true
        },
        mocks: {
          $nuxt: {
            $apiService: { },
          },
          $suggestionService: { getBaseTagSet () { return [] } }
        }
      }
    })
  })

  it('event mode defaults to in-person', function () {
    expect(wrapper.find('.event-mode input[type="radio"][value="in-person"]').element.checked).toBe(true)
    expect(wrapper.vm.calendar_event.mode).toEqual('in-person')
  })

  it('event mode can be selected', async function () {
    expect(wrapper.vm.calendar_event.mode).toEqual('in-person')
    await wrapper.find('.event-mode input[type="radio"][value="online"]').setChecked(true)
    expect(wrapper.vm.calendar_event.mode).toEqual('online')
    expect(wrapper.vm.calendar_event.mode).toEqual('online')
  })

  it('event category can be selected', async function () {
    await wrapper.find('.event-category input[type="radio"][value="single-day-event"]').setChecked(true)
    expect(wrapper.vm.eventCategory).toEqual('single-day-event')
    expect(wrapper.vm.calendar_event.category).toEqual('single-day-event')
  })

  it('event category can be changed', async function () {
    await wrapper.find('.event-category input[type="radio"][value="single-day-event"]').setChecked(true)
    expect(wrapper.vm.eventCategory).toEqual('single-day-event')
    await wrapper.find('.event-category input[type="radio"][value="multi-day-event"]').setChecked(true)
    expect(wrapper.vm.eventCategory).toEqual('multi-day-event')
    expect(wrapper.vm.calendar_event.category).toEqual('multi-day-event')
    expect(wrapper.vm.calendar_event.category).not.toEqual('single-day-event')
  })

  it('event mode and category can be changed without affecting the other', async function () {
    await wrapper.find('.event-mode input[type="radio"][value="in-person"]').setChecked(true)
    await wrapper.find('.event-category input[type="radio"][value="single-day-event"]').setChecked(true)
    expect(wrapper.vm.calendar_event.mode).toEqual('in-person')
    expect(wrapper.vm.eventCategory).toEqual('single-day-event')
    expect(wrapper.vm.calendar_event.category).toEqual('single-day-event')
    await wrapper.find('.event-mode input[type="radio"][value="hybrid"]').setChecked(true)
    expect(wrapper.vm.calendar_event.mode).toEqual('hybrid')
    expect(wrapper.vm.eventCategory).toEqual('single-day-event')
    expect(wrapper.vm.calendar_event.category).toEqual('single-day-event')
    await wrapper.find('.event-category input[type="radio"][value="multi-day-event"]').setChecked(true)
    expect(wrapper.vm.calendar_event.mode).toEqual('hybrid')
    expect(wrapper.vm.eventCategory).toEqual('multi-day-event')
    expect(wrapper.vm.calendar_event.category).toEqual('multi-day-event')
  })

  it('event category "other" allows user-defined description', async function () {
    // input should not exist until "other" selected
    expect(wrapper.find('.category-other-description').exists()).toBe(false)
    await wrapper.find('.event-category input[type="radio"][value="other"]').setChecked(true)
    expect(wrapper.find('.category-other-description').exists()).toBe(true)

    // should be editable
    expect(wrapper.vm.eventCategory).toEqual('other')
    expect(wrapper.vm.calendar_event.category).toEqual('other')
    // ideally we'd grab the '.category-other-description input' and set its value, but Jest
    // can't seem to find it; to work around that we're just setting the computed property
    wrapper.vm.eventCategoryOther = 'Something fun!'
    expect(wrapper.vm.eventCategory).toEqual('other')
    expect(wrapper.vm.calendar_event.category).toEqual('other:Something fun!')
  })

  it('event category "other" can handle punctuation', async function () {
    await wrapper.setData({
      calendar_event: Object.assign({}, wrapper.vm.calendar_event, {
        mode: 'in-person',
        category: 'other:Creativity'
      })
    })
    expect(wrapper.vm.eventCategoryOther).toEqual('Creativity')
    wrapper.vm.eventCategoryOther = 'Colons:are:special.'
    expect(wrapper.vm.eventCategory).toEqual('other')
    expect(wrapper.vm.calendar_event.category).toEqual('other:Colons:are:special.')
  })

  it('sets owning_partner_id based on prop', async () => {
    const partner = 'wrfl'

    const apiPost = wrapper.vm.$nuxt.$apiService.post = vi.fn(() => Promise.resolve({}))
    wrapper.vm.$nuxt.$apiService.uploadEventImage = vi.fn().mockResolvedValue(
      { data: { imagePath: 'image.jpg' } }
    )

    // unset when prop is null
    await wrapper.vm.UploadEvent()
    expect(apiPost.mock.calls.length).toBe(1)
    expect(apiPost.mock.calls[0][1].owning_partner_id).toBeNull()

    // === prop when prop is set
    await wrapper.setProps({ owningPartnerId: partner })
    await wrapper.vm.UploadEvent()
    expect(apiPost.mock.calls.length).toBe(2)
    expect(apiPost.mock.calls[1][1].owning_partner_id).toBe(partner)
  })

  it('strips query params off Facebook links', async () => {
    const link = 'https://facebook.com/events/1234567890/'
    const apiPost = wrapper.vm.$nuxt.$apiService.post = vi.fn(() => Promise.resolve({}))
    wrapper.vm.$nuxt.$apiService.uploadEventImage = vi.fn().mockResolvedValue(
      { data: { imagePath: 'image.jpg' } }
    )

    wrapper.vm.calendar_event.fb_event_link = `${link}?context={"weird":"tracking-nonsense"}`

    await wrapper.vm.UploadEvent()
    expect(apiPost.mock.calls.length).toBe(1)
    expect(apiPost.mock.calls[0][1].fb_event_link).toBe(link)
  })

  it('strips query params off Eventbrite links', async () => {
    const link = 'https://www.eventbrite.com/e/some-event-012345678910'
    const apiPost = wrapper.vm.$nuxt.$apiService.post = vi.fn(() => Promise.resolve({}))
    wrapper.vm.$nuxt.$apiService.uploadEventImage = vi.fn().mockResolvedValue(
      { data: { imagePath: 'image.jpg' } }
    )

    wrapper.vm.calendar_event.eventbrite_link = `${link}?fbcid=gibberishgibberishandmoregibberish`

    await wrapper.vm.UploadEvent()
    expect(apiPost.mock.calls.length).toBe(1)
    expect(apiPost.mock.calls[0][1].eventbrite_link).toBe(link)
  })

  it('shows condition controls in edit mode', async () => {
    expect(wrapper.findComponent('.status-container').exists()).toBe(true)

    // ...but not in upload mode
    await wrapper.setProps({ user_action: 'upload' })
    expect(wrapper.findComponent('.status-container').exists()).toBe(false)
  })

  it('conditions can be changed', async () => {
    expect(wrapper.vm.calendar_event.condition).toEqual([])
    await wrapper.find('.status-container input[type="checkbox"][value="postponed"]').setChecked(true)
    expect(wrapper.vm.calendar_event.condition).toEqual(['postponed'])
    await wrapper.find('.status-container input[type="checkbox"][value="sold-out"]').setChecked(true)
    expect(wrapper.vm.calendar_event.condition).toEqual(['postponed', 'sold-out'])
    await wrapper.find('.status-container input[type="checkbox"][value="postponed"]').setChecked(false)
    expect(wrapper.vm.calendar_event.condition).toEqual(['sold-out'])
  })

  it('isDirty method returns false if no edits have been made', () => {
    expect(wrapper.vm.isDirty()).toBe(false)
  });

  it('isDirty method returns true if any fields have been changed', async () => {
    await wrapper.find('.event-mode input[type="radio"][value="online"]').setChecked(true)
    expect(wrapper.vm.isDirty()).toBe(true)
  });

  describe('with a prefilled store event', () => {
    const prefill = {
      title: 'Foo',
      brief_description: 'A short thing',
      admission_fee: '$5',
      mode: 'online',
      organizer_contact: 'a@b.co',
    }

    beforeEach(() => {
      const prefilledStore = createStore({
        state: {},
        getters: {
          GetCurrentEvent: () => ({ ...getEmptyCalendarEvent(), ...prefill })
        }
      })

      wrapper = shallowMount(SubmissionForm, {
        propsData: {
          user_action: 'upload',
          user_role: 'regular'
        },
        global: {
          plugins: [prefilledStore],
          renderStubDefaultSlot: true,
          stubs: {
            'vue-editor': true
          },
          mocks: {
            $nuxt: {
              $apiService: { },
            },
            $suggestionService: { getBaseTagSet () { return [] } }
          }
        }
      })
    })

    it('renders the prefilled values', () => {
      expect(wrapper.vm.calendar_event).toMatchObject(prefill)
      expect(wrapper.find('.event-mode input[type="radio"][value="online"]').element.checked).toBe(true)
      expect(wrapper.find('.event-mode input[type="radio"][value="in-person"]').element.checked).toBe(false)
    })

    it('is not dirty right after a prefilled load', () => {
      expect(wrapper.vm.isDirty()).toBe(false)
    })

    it('becomes dirty once the user edits a prefilled field', async () => {
      await wrapper.find('.event-mode input[type="radio"][value="hybrid"]').setChecked(true)
      expect(wrapper.vm.isDirty()).toBe(true)
    })
  })

  describe('with a prefilled category', () => {
    function mountWithCategory(category, props = {}) {
      const prefilledStore = createStore({
        state: {},
        getters: {
          GetCurrentEvent: () => ({ ...getEmptyCalendarEvent(), category })
        }
      })

      return shallowMount(SubmissionForm, {
        propsData: {
          user_action: 'upload',
          user_role: 'regular',
          ...props
        },
        global: {
          plugins: [prefilledStore],
          renderStubDefaultSlot: true,
          stubs: {
            'vue-editor': true
          },
          mocks: {
            $nuxt: {
              $apiService: { },
            },
            $suggestionService: { getBaseTagSet () { return [] } }
          }
        }
      })
    }

    const dateEditor = (w) => w.findComponent({ name: 'EventDateTimesVenuesEditor' })

    it('checks the category radio and shows the date editor', () => {
      wrapper = mountWithCategory('gallery-show')
      expect(wrapper.find('input[name="eventCategory"][value="gallery-show"]').element.checked).toBe(true)
      expect(dateEditor(wrapper).exists()).toBe(true)
      expect(wrapper.vm.isDirty()).toBe(false)
    })

    it('checks other and fills in its text', () => {
      wrapper = mountWithCategory('other:Talk: part 2')
      expect(wrapper.find('input[name="eventCategory"][value="other"]').element.checked).toBe(true)
      expect(wrapper.vm.eventCategoryOther).toBe('Talk: part 2')
      expect(dateEditor(wrapper).exists()).toBe(true)
    })

    it('passes prefilled open date entries to the date editor without making the form dirty', () => {
      const open = [{ key: 'prefill-0', date: '2026-12-17', start: '20:00', end: null, timezone: 'US/Eastern', venue_id: null }]
      wrapper = mountWithCategory('other', { prefillOpenDateTimes: open })

      expect(dateEditor(wrapper).props('openEntries')).toEqual(open)
      expect(wrapper.vm.calendar_event.date_times).toEqual([])
      expect(wrapper.vm.isDirty()).toBe(false)
    })

        it('hides the date editor for an online resource', () => {
      wrapper = mountWithCategory('online-resource')
      expect(wrapper.find('input[name="eventCategory"][value="online-resource"]').element.checked).toBe(true)
      expect(dateEditor(wrapper).exists()).toBe(false)
    })
  })

  describe('suggestions for a prefilled description', () => {
    function mountWith(eventOverrides, user_action = 'upload') {
      const suggestionService = {
        getBaseTagSet () { return [] },
        getSuggestionsForDescription: vi.fn(() => Promise.resolve(['music'])),
        getBriefDescriptionFromFullDescription: vi.fn(() => Promise.resolve({ summary: 'A summary' }))
      }
      const store = createStore({
        state: {},
        getters: {
          GetCurrentEvent: () => ({ ...getEmptyCalendarEvent(), ...eventOverrides })
        }
      })
      const wrapper = shallowMount(SubmissionForm, {
        propsData: { user_action, user_role: 'regular' },
        global: {
          plugins: [store],
          renderStubDefaultSlot: true,
          stubs: { 'vue-editor': true },
          mocks: {
            $nuxt: { $apiService: { } },
            $suggestionService: suggestionService
          }
        }
      })
      return Object.assign(suggestionService, { wrapper })
    }

    it('asks for tags and a summary on mount when a description is prefilled', () => {
      const service = mountWith({ description: '<p>Live jazz on the river</p>' })
      expect(service.getSuggestionsForDescription).toHaveBeenCalledWith('<p>Live jazz on the river</p>')
      expect(service.getBriefDescriptionFromFullDescription).toHaveBeenCalledWith('<p>Live jazz on the river</p>')
    })

    it('does not ask for a summary when brief_description is also prefilled', () => {
      const service = mountWith({ description: '<p>Live jazz</p>', brief_description: 'Jazz' })
      expect(service.getSuggestionsForDescription).toHaveBeenCalled()
      expect(service.getBriefDescriptionFromFullDescription).not.toHaveBeenCalled()
    })

    it('does nothing on mount without a description', () => {
      const service = mountWith({})
      expect(service.getSuggestionsForDescription).not.toHaveBeenCalled()
      expect(service.getBriefDescriptionFromFullDescription).not.toHaveBeenCalled()
    })

    it('treats Quill reformatting and applied suggestions as the baseline, not as user edits', async () => {
      const { wrapper } = mountWith({ description: '<ul><li>Live jazz</li></ul>' })
      // what Quill does to the HTML right after load
      wrapper.vm.calendar_event.description = '<ol><li data-list="bullet"><span class="ql-ui" contenteditable="false"></span>Live jazz</li></ol>'
      await flushPromises()
      expect(wrapper.vm.calendar_event.tags).toEqual(['music'])
      expect(wrapper.vm.calendar_event.brief_description).toBe('A summary')
      expect(wrapper.vm.isDirty()).toBe(false)
    })

    it('counts description changes as edits once the editor has had focus', async () => {
      const { wrapper } = mountWith({ description: '<p>Live jazz</p>' })
      await flushPromises()
      wrapper.findComponent({ name: 'RichEditor' }).vm.$emit('focus')
      wrapper.vm.calendar_event.description = '<p>Live jazz, edited</p>'
      await flushPromises()
      expect(wrapper.vm.isDirty()).toBe(true)
    })

    it('counts edits to other fields as changes', async () => {
      const { wrapper } = mountWith({ description: '<p>Live jazz</p>' })
      await flushPromises()
      wrapper.vm.calendar_event.title = 'Changed'
      expect(wrapper.vm.isDirty()).toBe(true)
    })

    it('does nothing on mount when editing an existing event', () => {
      const service = mountWith({ description: '<p>Existing</p>' }, 'edit')
      expect(service.getSuggestionsForDescription).not.toHaveBeenCalled()
      expect(service.getBriefDescriptionFromFullDescription).not.toHaveBeenCalled()
    })
  })

  // function getFilledOutEvent() {
  //   return {
  //     'id': '',
  //     'title': 'An Event ( 1 to 2 on 12th)',
  //     'date_times': [
  //       {
  //         'optional_title': '',
  //         'start_time': '2020-01-31T18:00:00.000Z',
  //         'end_time': '2020-01-31T19:00:00.000Z'
  //       }
  //     ],
  //     'image': 'https://s3.us-east-2.amazonaws.com/test-downloader/uploads/fbde5881-7ac7-4e3f-9a8c-daa6d9ef84df.jpg',
  //     'social_image': '',
  //     'organizers': [],
  //     'admission_fee': 'none',
  //     'venue': {
  //       'name': '',
  //       'id': '',
  //       'slug': '',
  //       'createdAt': '',
  //       'updatedAt': '',
  //       'g_map_link': '',
  //       'address': ''
  //     },
  //     'brief_description': 'Brief Desc',
  //     'description': '<p>Full Desc</p>',
  //     'website_link': '',
  //     'eventbrite_link': '',
  //     'fb_event_link': '',
  //     'ticket_link': '',
  //     'organizer_contact': 'chris.wininger@gmail..com',
  //     'multi_day': false,
  //     'venue_id': 'c2d65c4b-dee1-4449-9337-7e2de70dd1ad',
  //     'venue_name': 'Wyman, Mosciski and Wyman'
  //   }
  // }

  // function getMockVenueResponse(venueId) {
  //   return {
  //     'data': {
  //       'status': 'success',
  //       'venue': {
  //         'id': venueId,
  //         'name': 'Moore - Lakin',
  //         'slug': 'ea-in-deleniti',
  //         'address': '3290 Amya Trail',
  //         'g_map_link': 'https://caden.com',
  //         'createdAt': '2020-01-11T15:15:13.833Z',
  //         'updatedAt': '2020-01-11T15:15:13.833Z'
  //       }
  //     },
  //     'status': 200,
  //     'statusText': 'OK',
  //     'headers': {
  //       'content-type': 'application/json; charset=utf-8'
  //     },
  //     'config': {
  //       'url': 'http://localhost:3003/venues/ccafb16c-8d6d-4d7d-9a1a-c0a1256dde32',
  //       'method': 'get',
  //       'headers': {
  //         'Accept': 'application/json, text/plain, */*'
  //       },
  //       'transformRequest': [
  //         null
  //       ],
  //       'transformResponse': [
  //         null
  //       ],
  //       'timeout': 0,
  //       'xsrfCookieName': 'XSRF-TOKEN',
  //       'xsrfHeaderName': 'X-XSRF-TOKEN',
  //       'maxContentLength': -1
  //     },
  //     'request': {}
  //   }
  // }
})
