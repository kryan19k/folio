import pg from "pg";
export async function connect() {
  if (!process.env.DATABASE_URL) { console.error("Set DATABASE_URL in .env.local"); process.exit(1); }
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 15000 });
  await client.connect();
  return client;
}
