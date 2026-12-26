import fs from "node:fs";
import path from "node:path";
import { cfg } from "./config";

export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
  /** Several statements, no parameters (migrations). */
  exec(text: string): Promise<void>;
  close(): Promise<void>;
}

/** Local Postgres in WebAssembly. `dir` undefined = in memory (tests, evals). */
export async function createPgliteDb(dir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { vector } = await import("@electric-sql/pglite-pgvector");
  const pg = dir
    ? new PGlite(dir, { extensions: { vector } })
    : new PGlite({ extensions: { vector } });
  return {
    async query<T>(text: string, params: unknown[] = []) {
      return (await pg.query(text, params)).rows as T[];
    },
    async exec(text: string) {
      await pg.exec(text);
    },
    close: () => pg.close(),
  };
}

/** Supabase or any Postgres with pgvector. */
export async function createPostgresDb(url: string): Promise<Db> {
  const postgres = (await import("postgres")).default;
  // prepare: false works with Supabase's transaction pooler.
  const sql = postgres(url, { prepare: false, max: 5 });
  return {
    async query<T>(text: string, params: unknown[] = []) {
      return (await sql.unsafe(text, params as never[])) as unknown as T[];
    },
    async exec(text: string) {
      await sql.unsafe(text);
    },
    close: () => sql.end(),
  };
}

const MIGRATIONS = path.join(process.cwd(), "db", "migrations");

export async function migrate(db: Db) {
  await db.exec(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set(
    (await db.query<{ name: string }>("select name from schema_migrations")).map((r) => r.name),
  );
  const files = fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    if (done.has(file)) continue;
    await db.exec(fs.readFileSync(path.join(MIGRATIONS, file), "utf8"));
    await db.query("insert into schema_migrations (name) values ($1)", [file]);
  }
}

const g = globalThis as unknown as { __supportDb?: Promise<Db> };

/** One shared connection per server process (survives dev hot reloads). */
export function getDb(): Promise<Db> {
  if (!g.__supportDb) {
    g.__supportDb = (async () => {
      const c = cfg();
      const db = c.databaseUrl
        ? await createPostgresDb(c.databaseUrl)
        : await createPgliteDb(path.join(/*turbopackIgnore: true*/ process.cwd(), c.pgliteDir));
      await migrate(db);
      return db;
    })();
    g.__supportDb.catch(() => {
      g.__supportDb = undefined;
    });
  }
  return g.__supportDb;
}
