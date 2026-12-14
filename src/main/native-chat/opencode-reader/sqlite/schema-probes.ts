import type SyncDatabase from '../../../sqlite/sync-database'

type Database = SyncDatabase.Database

export function tableExists(db: Database, tableName: string): boolean {
  const row: { found?: number } | undefined = db
    .prepare("SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(tableName)
  return row?.found === 1
}

export function columnExists(db: Database, tableName: string, columnName: string): boolean {
  const rows: { name?: string }[] = db.prepare(`PRAGMA table_info(${tableName})`).all()
  return rows.some((row) => row.name === columnName)
}
