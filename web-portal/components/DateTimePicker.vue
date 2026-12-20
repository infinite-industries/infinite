<template>
  <div id="cal-container">
    <div class="time-date-input-box">
      <div class="time-date-entry">
        <div class="date-line">
          <span class="time-range-part">
            <span class="time-range-label">On</span>
            <date-picker id="date-picker" v-model="picker" :allow-past="allowPast" placeholder="Select date" />
          </span>
        </div>
        <div class="time-line">
          <!-- keep each label with its time picker so they wrap together on narrow screens -->
          <span class="time-range-part">
            <span class="time-range-label">from</span>
            <time-picker
              id="start-time"
              v-model:hour="start_hour"
              v-model:minute="start_minute"
              v-model:ampm="start_ampm"
              :invalidHour="start_hour_invalid"
              :invalidMinute="start_minute_invalid"
              hour-ref="startHourInput"
              min-ref="startMinInput"
              ampm-ref="startAmPm"
            />
          </span>
          <span class="time-range-part">
            <span class="time-range-label">to</span>
            <time-picker
              id="end-time"
              v-model:hour="end_hour"
              v-model:minute="end_minute"
              v-model:ampm="end_ampm"
              :invalidHour="end_hour_invalid"
              :invalidMinute="end_minute_invalid"
              hour-ref="endHourInput"
              min-ref="endMinInput"
              ampm-ref="endAmPm"
            />
          </span>
        </div>
        <select class="timezone-select" ref="eventTimezone" name="event_timezone" v-model="event_timezone">
          <option v-for="(tz) in $config.public.timezoneOptions.split(',')" :key="tz">
            {{ tz }}
          </option>
        </select>

        <div v-if="chrono_order_invalid" class="error--text">
          End time for the event must follow the start time. Unless you are a Time Lord, of course...
        </div>
      </div>
    </div>
  </div>
</template>

<script>
  import momenttz from 'moment-timezone'
  import DatePicker from '@/components/DatePicker.vue'
  import TimePicker from '@/components/TimePicker.vue'

  // this is how the date/time is stored in data and sent to the server
  const dateTimeStorageFormat = momenttz.ISO_8601

  // this format is used for parsing date/times extracted from the picker before storing them
  const dateTimePickerFormat = 'YYYY-MM-DD hh:mm:a zz'

  export default {
    name: 'DateTimePicker',
    props: {
      mode: {
        type: String,
        default: 'upload',
        validator: value => value === 'upload' || value === 'edit'
      },
      modelValue: {
        type: Object,
        default: () => ({})
      }
    },
    beforeUnmount: function () {
      document.removeEventListener('mousedown', this.onDocumentClick)
    },
    emits: ['update:modelValue'],
    data: function () {
      return {
        introduction: true,
        picker: null,
        edit_mode: false,
        time_segment_index: 0,
        start_hour: '',
        start_minute: '',
        start_ampm: 'pm',
        end_hour: '',
        end_minute: '',
        end_ampm: 'pm',
        event_timezone: this.$config.public.timezoneDefault,
        show_calendar_modal: false,
        multi_day: false
      }
    },
    mounted: function () {
      this.setDefaultDateAndTimes();
    },
    methods: {
      setDefaultDateAndTimes: function () {
        const tz = this.event_timezone || this.$config.public.timezoneDefault;
        const currentTime = momenttz.tz(tz);

        this.picker = currentTime.format('YYYY-MM-DD');
        this.start_hour = '';
        this.start_minute = '00';
        this.start_ampm = 'pm';
        this.end_hour = '';
        this.end_minute = '00';
        this.end_ampm = 'pm';
      },

      AllowedDates: function (val) {
        // in edit mode, anything goes
        // otherwise, disallow days in the past
        return this.mode === 'edit' || momenttz(val).isSameOrAfter(momenttz().subtract(1, 'd'))
      },

      /* Converts start and end times stored in data to formatted strings for display in the ui */
      FormattedDateTime: function (start, end, timezone) {
        return momenttz.tz(start, dateTimeStorageFormat, timezone).format('dddd, MMMM Do, h:mma') + ' - ' +
          momenttz.tz(end, dateTimeStorageFormat, timezone).format('h:mma') + ' ' + timezone
      },

      CheckForFocusOutHour: function (type) {
        const which_hour = (type === 'START') ? 'start_hour' : 'end_hour'

        if (this.$data[which_hour].length >= 2) {
          if (this.$data[which_hour] >= 1 && this.$data[which_hour] <= 12) {
            return false
          } else {
            return true
          }
        }
      },

      CheckForFocusOutMin: function (type) {
        const which_minute = (type === 'START') ? 'start_minute' : 'end_minute'

        if (this.$data[which_minute].length >= 2) {
          if (this.$data[which_minute] >= 0 && this.$data[which_minute] <= 59) {
            return false
          } else {
            return true
          }
        }
      },

      setSelection: function (entry) {
        if (!entry) {
          this.resetSelection()
          return
        }

        this.event_timezone = entry.timezone || this.$config.public.timezoneDefault

        const start_time = momenttz(entry.start_time).tz(this.event_timezone)
        // TODO: no idea why nextTick-ing this is necessary, but without it
        // some weird rest behavior is winning over this
        this.$nextTick(() => this.picker = start_time.format('YYYY-MM-DD'))
        this.start_hour = start_time.format('hh')
        this.start_minute = start_time.format('mm')
        this.start_ampm = start_time.format('a')

        const end_time = momenttz(entry.end_time).tz(this.event_timezone)
        this.end_hour = end_time.format('hh')
        this.end_minute = end_time.format('mm')
        this.end_ampm = end_time.format('a')
      },

      /**
       * Fills in only the values given: `date` (YYYY-MM-DD) and 24-hour
       * `start`/`end` (HH:mm) wall times. A missing date stays empty
       * rather than defaulting to today, so we never guess for the user.
       */
      setPartialSelection: function ({ date, start, end, timezone } = {}) {
        this.event_timezone = timezone || this.$config.public.timezoneDefault
        // same reset race as setSelection
        this.$nextTick(() => this.picker = date || null)

        if (start) {
          const time = momenttz(start, 'HH:mm')
          this.start_hour = time.format('hh')
          this.start_minute = time.format('mm')
          this.start_ampm = time.format('a')
        }

        if (end) {
          const time = momenttz(end, 'HH:mm')
          this.end_hour = time.format('hh')
          this.end_minute = time.format('mm')
          this.end_ampm = time.format('a')
        }
      },

      getCurrentSelection: function () {
        if (!this.picker || !this.start_hour || !this.end_hour) {
          return null
        }

        return {
          start_time: this.check_start_time.toISOString(),
          end_time: this.check_end_time.toISOString(),
          timezone: this.event_timezone
        }
      },

      isSelectionValid: function () {
        return this.validate_time
      },

      resetSelection: function () {
        this.picker = null
        this.introduction = false
        this.edit_mode = false
        this.show_calendar_modal = false
        this.clearTimePickers()
        this.setDefaultDateAndTimes()
      },

      reset: function () {
        this.resetSelection()
      },

      clearTimePickers: function () {
        this.start_hour = ''
        this.start_minute = ''
        this.start_ampm = 'pm'
        this.end_hour = ''
        this.end_minute = ''
        this.end_ampm = 'pm'
      },
    },
    computed: {
      allowPast: function() {
        return this.mode === 'edit'
      },
      start_hour_invalid: function () {
        return this.CheckForFocusOutHour('START')
      },
      start_minute_invalid: function () {
        return this.CheckForFocusOutMin('START')
      },
      end_hour_invalid: function () {
        return this.CheckForFocusOutHour('END')
      },
      end_minute_invalid: function () {
        return this.CheckForFocusOutMin('END')
      },
      chrono_order_invalid: function () {
        if ((this.check_start_time._isValid) && (this.check_end_time._isValid)) {
          if ((this.start_hour !== '') && (this.end_hour !== '')) {
            if (this.check_start_time.isSameOrAfter(this.check_end_time)) {
              return true
            // TODO deal with the case when hours are the same and minutes are being entered
            } else {
              return false
            }
          } else {
            return false
          }
        } else {
          return false
        }
      },
      dates_and_times: function () {
        return this.modelValue
      },
      check_start_time: function () {
        return momenttz.tz(`${this.picker} ${this.start_hour}:${this.start_minute}:${this.start_ampm}`,
                           dateTimePickerFormat, this.event_timezone)
      },
      check_end_time: function () {
        const temp_date_time = momenttz.tz(`${this.picker} ${this.end_hour}:${this.end_minute}:${this.end_ampm}`,
                                           dateTimePickerFormat, this.event_timezone)

        // if start is PM and end is AM, event crosses into the next day
        // move end time to the next day
        // TODO: this doesn't handle all cases where start > end, particularly
        // when you want to do e.g. 10AM - 2AM (next day)
        // TRY (copied from dead code in SubmissionForm):
        // if (moment(eventDate.time_end).isBefore(moment(eventDate.time_start))) {
        //   eventDate.time_end = moment(eventDate.time_end).add(1, 'd').format('YYYY-MM-DD HH:mm:ss')
        // }
        if ((this.start_ampm === 'pm') && (this.end_ampm === 'am')) {
          return momenttz(temp_date_time).add(1, 'd')
        } else {
          return temp_date_time
        }
      },
      validate_time: function () {
        if (!this.chrono_order_invalid) {
          if ((this.start_hour !== '') && (this.end_hour !== '')) {
            return true
          } else {
            return false
          }
        } else {
          return false
        }
      }
    },
    components: {
      'date-picker': DatePicker,
      'time-picker': TimePicker
    }
  }
</script>

<style scoped>
  #cal-container {
    background-color: white;
    padding: 10px;
    font-family: 'Open Sans', sans-serif;
    width: 100%;
    box-sizing: border-box;
  }

  @media screen and (min-width: 875px) {
    #cal-container {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 15px;
    }

    .time-date-entry {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 8px;
      max-width: none;
    }

    .date-line,
    .time-line {
      min-height: 0;
      flex-shrink: 0;
      max-width: 100%;
    }

    .time-date-entry > .time-line {
      align-items: baseline;
      flex-wrap: wrap;
      margin-top: 0;
    }

    .time-date-entry > .timezone-select {
      margin: 0;
      max-width: 100%;
    }
  }

  .time-date-input-box {
    width: 100%;
    box-sizing: border-box;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
  }

  .time-date-entry {
    flex: 1 1 320px;
    max-width: 720px;
    min-width: 0;
    min-height: 50px;
  }

  .timezone-select {
    display: block;
    margin: 8px 0 0;
    padding: 2px;
    outline: 1px solid rgb(187, 187, 187);
    border-radius: 3px;
  }

  .date-line {
    min-height: 28px;
  }

  .time-line {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    min-height: 34px;
    margin-top: 8px;
  }

  .time-line > .time-part {
    white-space: nowrap;
  }

  .time-range-part {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
  }

  /* on narrow screens on/from/to stack, so give the labels equal width to line up the date and time pickers */
  @media screen and (max-width: 874px) {
    .time-range-label {
      min-width: 2.5em;
    }
  }

  .date-time-picker-actions {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    justify-content: center;
    gap: 10px;
    flex-shrink: 0;
    width: calc(100% / 6);
    min-width: 110px;
    max-width: 160px;
  }

  .date-time-picker-actions > * {
    width: 100%;
  }

  /* This overrides some Vuetify reset styling so that the meridiem selects */
  /* are easier to identify as interactive form controls. */
  .time-date-entry select {
    appearance: auto;
    -moz-appearance: auto;
    -webkit-appearance: auto;
  }

  /* This used to be exposed by Vuetify, not as of v3. */
  .error--text {
    color: #dd2c00 !important;
  }

  .time-list-item {
    background-color: #f2f2f2;
  }

  @media only screen and (min-width: 850px) {
    .time-list-item {
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: baseline;
    }

    .time-list-item > :first-child {
      padding: 0 0.5rem;
    }
  }

  .link-button {
  /* Remove default browser button styling */
  background: none;
  border: none;
  padding: 0;
  margin: 0;
  font: inherit; /* Inherits font-family, size, and weight from parent */

  /* Apply link styling */
  color: #0066cc;
  text-decoration: underline;
  cursor: pointer; /* Changes pointer to the hand icon on hover */
}
 .link-button:hover,
 .link-button:focus {
  color: #004499;
  text-decoration: none; /* Removes underline on hover */
}

</style>
