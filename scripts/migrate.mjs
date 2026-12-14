// Applies supabase/migrations/*.sql once each. Run locally: npm run db:migrate
import { readdirSync, readFileSync } from "node:fs";
import { connect } from "./db.mjs";

const dir = new URL("../supabase/migrations/", import.meta.url);
const db = await connect();
try {
  await db.query("create schema if not exists private; create table if not exists private.migrations (name text primary key, applied_at timestamptz not null default now())");
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if ((await db.query("select 1 from private.migrations where name = $1", [name])).rowCount) { console.log(`already applied ${name}`); continue; }
    await db.query("begin");
    try {
      await db.query(readFileSync(new URL(name, dir), "utf8"));
      await db.query("insert into private.migrations (name) values ($1)", [name]);
      await db.query("commit");
    } catch (error) { await db.query("rollback"); throw error; }
    console.log(`applied ${name}`);
  }
  await db.query("notify pgrst, 'reload schema'");
} finally { await db.end(); }
