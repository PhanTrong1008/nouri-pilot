import { is } from 'drizzle-orm'
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core'
import { expect, it } from 'vitest'
import manifest from '../package.json'
import * as schema from './schema'

/**
 * Postgres does not index foreign key columns by itself. Without an index, deleting a parent row
 * scans the whole child table to find the rows it cascades to or sets null.
 */
it('indexes every foreign key that a delete cascades to or sets null', () => {
  const tables = Object.values(schema).filter((value) => is(value, PgTable))
  const checked: string[] = []
  const unindexed: string[] = []

  for (const table of tables) {
    const config = getTableConfig(table)
    const leadingColumns = [
      ...config.indexes.map(({ config: index }) => {
        const [first] = index.columns
        return first && 'name' in first ? first.name : undefined // an expression index leads with SQL
      }),
      // A primary key counts: Postgres enforces it with a unique index.
      ...config.columns.filter((column) => column.primary).map((column) => column.name),
      ...config.primaryKeys.map((key) => key.columns[0]?.name),
    ]
    for (const foreignKey of config.foreignKeys) {
      if (foreignKey.onDelete !== 'cascade' && foreignKey.onDelete !== 'set null') continue
      const [column] = foreignKey.reference().columns
      const label = `${config.schema}.${config.name}.${column?.name} (on delete ${foreignKey.onDelete})`
      checked.push(label)
      if (!leadingColumns.includes(column?.name)) unindexed.push(label)
    }
  }

  expect(tables.length).toBeGreaterThan(0)
  expect(checked.length).toBeGreaterThan(0)
  expect(unindexed).toEqual([])
})

it('depends on no workspace package except contracts', () => {
  const workspaceDependencies = Object.keys({
    ...manifest.dependencies,
    ...manifest.devDependencies,
  }).filter((name) => name.startsWith('@nouri-pilot/'))

  expect(workspaceDependencies).toEqual(['@nouri-pilot/contracts'])
})
