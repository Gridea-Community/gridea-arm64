import { RemoteError } from './remote-content'
import { templates, formatPrompt } from '../helpers/mcp-prompts'

export function listPrompts() {
  return { prompts: templates.map(({ name, title, description, arguments: args }) => ({ name, title, description, arguments: args })) }
}

export function getPrompt(params: { name?: unknown, arguments?: unknown } | null) {
  const template = templates.find(t => t.name === params?.name)
  const args = params?.arguments === undefined ? {} : params.arguments
  if (!template || !args || typeof args !== 'object' || Array.isArray(args)
    || Object.keys(args).some(key => !template.arguments.some(a => a.name === key))) {
    throw new RemoteError('invalid_prompt')
  }
  const values: Record<string, string> = {}
  for (const field of template.arguments) {
    const value = (args as Record<string, unknown>)[field.name]
    if (value === undefined && !field.required) continue
    if (typeof value !== 'string' || value.length > 512 || (field.required && !value.trim())) {
      throw new RemoteError('invalid_prompt_arguments')
    }
    if (value.trim()) values[field.name] = value.trim()
  }
  const text = formatPrompt(template, values)
  return { description: template.description, messages: [{ role: 'user', content: { type: 'text', text } }] }
}
