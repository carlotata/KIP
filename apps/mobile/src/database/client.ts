import * as SQLite from 'expo-sqlite';
import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import * as schema from './schema';
import { KIP_SQLITE_MIGRATIONS } from './migrations';

export type KipDatabase = ExpoSQLiteDatabase<typeof schema>;

let sqliteInstance: SQLite.SQLiteDatabase | null = null;
let drizzleInstance: KipDatabase | null = null;

/**
 * Opens the local-first KIP SQLite database and applies pending migrations transactionally.
 * Note: For SQLCipher at-rest encryption on native dev builds, configure `expo-sqlite`
 * with `useSQLCipher: true` in app.config.ts and pass the device-keychain PRAGMA key.
 */
export async function initializeKipDatabase(): Promise<KipDatabase> {
  if (drizzleInstance) return drizzleInstance;

  sqliteInstance = await SQLite.openDatabaseAsync('kip_local.db');
  await sqliteInstance.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  await sqliteInstance.execAsync(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at INTEGER NOT NULL
    );
  `);

  const appliedRows = await sqliteInstance.getAllAsync<{ version: number }>(
    'SELECT version FROM schema_migrations',
  );
  const applied = new Set(appliedRows.map((r) => r.version));

  for (const migration of KIP_SQLITE_MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    await sqliteInstance.withTransactionAsync(async () => {
      await sqliteInstance!.execAsync(migration.sql);
      await sqliteInstance!.runAsync(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        [migration.version, migration.name, Date.now()],
      );
    });
  }

  drizzleInstance = drizzle(sqliteInstance, { schema });
  return drizzleInstance;
}

export function getKipDatabase(): KipDatabase {
  if (!drizzleInstance) {
    throw new Error('KIP database has not been initialized. Call initializeKipDatabase() first.');
  }
  return drizzleInstance;
}
