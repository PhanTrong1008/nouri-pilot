import { DatePickerInput, type DatePickerInputProps } from '@mantine/dates'

// Mantine leaves the calendar's arrow buttons, which show only an icon, without a name.
const ariaLabels = {
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  previousYear: 'Previous year',
  nextYear: 'Next year',
  previousDecade: 'Previous decade',
  nextDecade: 'Next decade',
}

/** Mantine's DatePickerInput for one day, written as 'Dec 10, 2026'. */
export function DayPickerInput(props: DatePickerInputProps) {
  return <DatePickerInput valueFormat="MMM D, YYYY" ariaLabels={ariaLabels} {...props} />
}
