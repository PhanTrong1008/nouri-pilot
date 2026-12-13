import { Alert } from '@mantine/core'
import classes from './form-error.module.css'

/** Why a form was not saved: its own check's problems, or the API's answer. Alert's role reads it out. */
export function FormError({ message }: { message: string }) {
  return (
    <Alert color="red" classNames={{ message: classes.message }}>
      {message}
    </Alert>
  )
}
