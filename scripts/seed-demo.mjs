// Idempotent demo seed. Run locally: npm run seed:demo
// Never deletes anything and never touches an existing document.
import { readFileSync } from "node:fs";
import { connect } from "./db.mjs";
// Node runs this TypeScript file directly; it has no imports of its own at run time.
import { designSystem, roadmap, strategy } from "../lib/templates.ts";

// Deliberately public demo credentials, shared with the login page.
const demo = JSON.parse(readFileSync(new URL("../lib/demo-accounts.json", import.meta.url), "utf8"));

const documents = {
  Alice: [["Product Roadmap", roadmap], ["Q1 Product Strategy", strategy]],
  Bob: [["Design System Update", designSystem]],
};
const sharedWith = { "Q1 Product Strategy": ["Bob", "editor"], "Design System Update": ["Alice", "viewer"] };
const ids = {}, shares = [];

const db = await connect();
try {
  await db.query("begin");
  for (const { name, email } of demo.accounts) {
    const found = await db.query("select id from auth.users where email = $1", [email]);
    let id = found.rows[0]?.id;
    if (id) {
      await db.query("update auth.users set encrypted_password = extensions.crypt($2, extensions.gen_salt('bf')) where id = $1", [id, demo.password]);
    } else {
      id = (await db.query(
        `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
           raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
           confirmation_token, recovery_token, email_change, email_change_token_new)
         values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', $1,
           extensions.crypt($2, extensions.gen_salt('bf')), now(),
           '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '') returning id`,
        [email, demo.password])).rows[0].id;
      await db.query(
        `insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
         values (gen_random_uuid(), $1::uuid, $1::uuid::text, 'email', jsonb_build_object('sub', $1::uuid::text, 'email', $2::text, 'email_verified', true), now(), now(), now())`,
        [id, email]);
    }
    await db.query("insert into public.profiles (id, email, display_name) values ($1, $2, $3) on conflict (id) do update set display_name = excluded.display_name", [id, email, name]);
    console.log(`${found.rowCount ? "updated" : "created"} ${email}`);
    ids[name] = id;
    for (const [title, content] of documents[name] ?? []) {
      if ((await db.query("select 1 from public.documents where owner_id = $1 and title = $2", [id, title])).rowCount) continue;
      const added = await db.query("insert into public.documents (owner_id, title, content, updated_by) values ($1, $2, $3, $1) returning id", [id, title, content]);
      console.log(`created ${title}`);
      if (sharedWith[title]) shares.push([added.rows[0].id, ...sharedWith[title]]);
    }
  }
  for (const [document, name, role] of shares)
    await db.query("insert into public.document_shares (document_id, user_id, role) values ($1, $2, $3)", [document, ids[name], role]);
  await db.query("commit");
} catch (error) { await db.query("rollback"); throw error; }
finally { await db.end(); }
