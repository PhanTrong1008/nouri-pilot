/**
 * Prepares the ignored local `.env` files from their committed `.env.example` files.
 *
 * - Creates a missing `.env` from its example (mode 0600).
 * - Appends keys that exist in the example but not in the local file; existing values are never changed.
 * - Generates one random AI_SERVICE_TOKEN and writes it to services/api/.env and services/ai/.env where it is empty.
 *
 * Run through `just setup` (or `bun run setup:env`).
 */
import { randomBytes } from 'node:crypto'
import {
  appendFileSync,
  chmodSync,
  copyFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { join, relative } from 'node:path'

const root = join(import.meta.dir, '..')
const workspaces = ['apps/web', 'services/api', 'services/ai', 'packages/db']
const tokenKey = 'AI_SERVICE_TOKEN'
const tokenFiles = ['services/api/.env', 'services/ai/.env'].map((file) => join(root, file))

const keyPattern = /^([A-Z][A-Z0-9_]*)=(.*)$/

function readEntries(file: string): Map<string, string> {
  const entries = new Map<string, string>()
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const match = keyPattern.exec(line.trim())
    if (match?.[1] !== undefined) entries.set(match[1], match[2] ?? '')
  }
  return entries
}

function show(file: string): string {
  return relative(root, file)
}

for (const workspace of workspaces) {
  const example = join(root, workspace, '.env.example')
  const target = join(root, workspace, '.env')

  if (!existsSync(target)) {
    copyFileSync(example, target)
    chmodSync(target, 0o600)
    console.log(`created ${show(target)}`)
    continue
  }

  const current = readEntries(target)
  const missing = [...readEntries(example)].filter(([key]) => !current.has(key))
  if (missing.length > 0) {
    const lines = missing.map(([key, value]) => `${key}=${value}`).join('\n')
    appendFileSync(target, `\n# Added by setup from .env.example\n${lines}\n`)
    console.log(`added ${missing.map(([key]) => key).join(', ')} to ${show(target)}`)
  } else {
    console.log(`kept ${show(target)}`)
  }
}

const tokens = tokenFiles.map((file) => readEntries(file).get(tokenKey) ?? '')
const [apiToken = '', aiToken = ''] = tokens
if (apiToken !== '' && aiToken !== '' && apiToken !== aiToken) {
  console.error(
    `${tokenKey} differs between ${tokenFiles.map(show).join(' and ')}. ` +
      'Make them equal (or clear both and rerun setup to generate a new one).',
  )
  process.exit(1)
}

// Both services reject tokens under 32 characters; copying a placeholder would loop back here.
const shortTokenFiles = tokenFiles.filter((_, index) => {
  const value = tokens[index] ?? ''
  return value !== '' && value.length < 32
})
if (shortTokenFiles.length > 0) {
  console.error(
    `${tokenKey} in ${shortTokenFiles.map(show).join(' and ')} is shorter than 32 characters. ` +
      'Clear it in both files and rerun setup to generate one.',
  )
  process.exit(1)
}

const token = apiToken || aiToken || randomBytes(32).toString('base64url')
for (const [index, file] of tokenFiles.entries()) {
  if (tokens[index] !== '') continue
  const text = readFileSync(file, 'utf8')
  const updated = new RegExp(`^${tokenKey}=.*$`, 'm').test(text)
    ? text.replace(new RegExp(`^${tokenKey}=.*$`, 'm'), `${tokenKey}=${token}`)
    : `${text.trimEnd()}\n${tokenKey}=${token}\n`
  writeFileSync(file, updated)
  console.log(`wrote ${tokenKey} to ${show(file)}`)
}
