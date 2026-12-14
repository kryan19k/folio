// Idempotent demo seed. Run locally: npm run seed:demo
// Never deletes anything and never touches an existing document.
import { readFileSync } from "node:fs";
import { connect } from "./db.mjs";

// Deliberately public demo credentials, shared with the login page.
const demo = JSON.parse(readFileSync(new URL("../lib/demo-accounts.json", import.meta.url), "utf8"));

const text = (t, ...marks) => ({ type: "text", text: t, ...(marks.length && { marks: marks.map((type) => ({ type })) }) });
const p = (...content) => ({ type: "paragraph", content });
const h = (level, t) => ({ type: "heading", attrs: { level }, content: [text(t)] });
const li = (t) => ({ type: "listItem", content: [p(text(t))] });
const sample = { type: "doc", content: [
  h(1, "Welcome to Folio"),
  p(text("A focused place to "), text("write", "bold"), text(", "), text("import", "italic"), text(" and "), text("share", "underline"), text(" documents.")),
  h(2, "Try it"),
  { type: "orderedList", attrs: { start: 1 }, content: [li("Edit this page and watch the save status."), li("Reload. Your formatting is still here."), li("Share it with Bob, then sign in as Bob.")] },
  h(2, "Good to know"),
  { type: "bulletList", content: [li("People you share with can view, not edit."), li("A link alone never grants access.")] },
] };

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
    if (name === "Alice" && !(await db.query("select 1 from public.documents where owner_id = $1 limit 1", [id])).rowCount) {
      await db.query("insert into public.documents (owner_id, title, content) values ($1, 'Welcome to Folio', $2)", [id, sample]);
      console.log("created sample document");
    }
  }
  await db.query("commit");
} catch (error) { await db.query("rollback"); throw error; }
finally { await db.end(); }
