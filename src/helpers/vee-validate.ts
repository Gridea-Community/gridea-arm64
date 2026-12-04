import { defineRule } from 'vee-validate'
let requiredMessage = 'This field is required'
defineRule('required', (value: unknown) => {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    (Array.isArray(value) && !value.length)
  )
    return requiredMessage
  return true
})
export function setRequiredMessage(message: string) {
  requiredMessage = message
}
