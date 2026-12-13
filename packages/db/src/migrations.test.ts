import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import journal from '../migrations/meta/_journal.json'

const { entries } = journal
const sqlFiles = readdirSync(new URL('../migrations', import.meta.url)).filter((file) =>
  file.endsWith('.sql'),
)

describe('the committed migration journal', () => {
  it('has entries', () => {
    expect(entries.length).toBeGreaterThan(0)
  })

  it('numbers its entries 0..n-1', () => {
    expect(entries.map((entry) => entry.idx)).toEqual(entries.map((_, index) => index))
  })

  // The migrator silently skips an entry that is not newer than the last applied one, so an older
  // branch migration merged late would never run.
  it('has strictly increasing timestamps', () => {
    const timestamps = entries.map((entry) => entry.when)
    expect(timestamps).toEqual(timestamps.toSorted((a, b) => a - b))
    expect(new Set(timestamps).size).toBe(timestamps.length)
  })

  it('lists exactly the .sql files in migrations/', () => {
    expect(entries.map((entry) => `${entry.tag}.sql`).toSorted()).toEqual(sqlFiles.toSorted())
  })
})
