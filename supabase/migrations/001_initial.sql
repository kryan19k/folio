-- Folio initial schema. Deny by default; every policy derives the actor from auth.uid().
create schema if not exists private;
revoke all on schema private from public;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  email text not null unique check (email = lower(email))
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'Untitled document'
    check (char_length(title) between 1 and 120),
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb
    check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 2097152),
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index documents_owner_updated_idx on public.documents (owner_id, updated_at desc);

create table public.document_shares (
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'viewer' check (role = 'viewer'),
  created_at timestamptz not null default now(),
  primary key (document_id, user_id)
);
create index document_shares_user_idx on public.document_shares (user_id, document_id);

-- The trigger is the only place revision/updated_at advance, so a direct
-- database client cannot skip or forge a revision.
create function private.advance_document_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.id := old.id;
  new.owner_id := old.owner_id;
  new.created_at := old.created_at;
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end $$;
create trigger documents_advance_revision before update on public.documents
  for each row execute function private.advance_document_revision();

-- SECURITY DEFINER helpers avoid documents <-> shares policy recursion.
create function private.is_document_owner(doc_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.documents d
    where d.id = doc_id and d.owner_id = (select auth.uid()))
$$;
create function private.has_document_share(doc_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.document_shares s
    where s.document_id = doc_id and s.user_id = (select auth.uid()))
$$;
revoke all on all functions in schema private from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_document_owner(uuid), private.has_document_share(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_shares enable row level security;

revoke all on public.profiles, public.documents, public.document_shares from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant select on public.documents to authenticated;
grant insert (owner_id, title, content) on public.documents to authenticated;
grant update (title, content) on public.documents to authenticated;
grant select, delete on public.document_shares to authenticated;
grant insert (document_id, user_id, role) on public.document_shares to authenticated;
-- Reserved for admin tooling; the running app never uses service_role.
grant all on public.profiles, public.documents, public.document_shares to service_role;

create policy "demo directory" on public.profiles for select to authenticated using (true);

create policy "read own or shared" on public.documents for select to authenticated
  using (owner_id = (select auth.uid()) or private.has_document_share(id));
create policy "create own" on public.documents for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "update own" on public.documents for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "read shares as owner or recipient" on public.document_shares for select to authenticated
  using (user_id = (select auth.uid()) or private.is_document_owner(document_id));
create policy "owner grants, never to self" on public.document_shares for insert to authenticated
  with check (private.is_document_owner(document_id) and user_id <> (select auth.uid()));
create policy "owner revokes" on public.document_shares for delete to authenticated
  using (private.is_document_owner(document_id));
