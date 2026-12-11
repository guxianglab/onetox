import SyncDatabase from '../../../sqlite/sync-database'

// Allow bounded contention waits for native reads without adding retries atop SQLite's busy handler (#15036).
const OPENCODE_SQLITE_BUSY_TIMEOUT_MS = 1_500

export function openOpenCodeDatabaseReadonly(dbPath: string): SyncDatabase {
  const db = new SyncDatabase(dbPath, {
    readonly: true,
    fileMustExist: true,
    timeout: OPENCODE_SQLITE_BUSY_TIMEOUT_MS
  })
  try {
    db.pragma('query_only = ON')
    return db
  } catch (error) {
    try {
      db.close()
    } catch {
      // Preserve the query_only setup failure if closing also fails.
    }
    throw error
  }
}

/** Materialize the read synchronously; the database closes before this function returns. */
export function readOpenCodeDatabase<T>(args: {
  dbPath: string
  read: (db: SyncDatabase) => T
}): T {
  const db = openOpenCodeDatabaseReadonly(args.dbPath)
  try {
    return args.read(db)
  } finally {
    db.close()
  }
}
