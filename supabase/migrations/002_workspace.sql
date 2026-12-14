-- Editors, trash, favorites, version history, comments and presence.

alter table public.documents
  add column trashed_at timestamptz,
  add column updated_by uuid references public.profiles(id) on delete set null;
update public.documents set updated_by = owner_id;
alter table public.documents drop constraint documents_content_check;
alter table public.documents add constraint documents_content_check
  check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 6291456);

alter table public.document_shares drop constraint document_shares_role_check;
alter table public.document_shares add constraint document_shares_role_check check (role in ('viewer', 'editor'));

-- The one place that decides what the signed-in user may do with a document.
-- Trashed documents are visible to their owner only.
create function private.document_role(doc_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when d.owner_id = (select auth.uid()) then 'owner' else s.role end
  from public.documents d
  left join public.document_shares s on s.document_id = d.id and s.user_id = (select auth.uid())
  where d.id = doc_id and (d.owner_id = (select auth.uid()) or d.trashed_at is null)
$$;

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  revision integer not null,
  title text not null,
  content jsonb not null,
  author_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index document_versions_idx on public.document_versions (document_id, created_at desc);

create table public.document_favorites (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  primary key (user_id, document_id)
);

create table public.document_comments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  parent_id uuid references public.document_comments(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  quote text check (char_length(quote) <= 300),
  position integer,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index document_comments_idx on public.document_comments (document_id, created_at);

create table public.document_presence (
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (document_id, user_id)
);

-- Keeps the state being replaced, at most once every five minutes or when the author changes.
create function private.save_version(d public.documents) returns void
language sql security definer set search_path = '' as $$
  insert into public.document_versions (document_id, revision, title, content, author_id, created_at)
  values (d.id, d.revision, d.title, d.content, d.updated_by, d.updated_at);
  delete from public.document_versions v where v.document_id = d.id and v.id not in (
    select k.id from public.document_versions k where k.document_id = d.id order by k.created_at desc limit 50);
$$;

create or replace function private.advance_document_revision() returns trigger
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  new.id := old.id;
  new.owner_id := old.owner_id;
  new.created_at := old.created_at;
  if new.trashed_at is distinct from old.trashed_at and actor is not null and actor <> old.owner_id then
    raise exception 'only the owner can trash a document' using errcode = '42501';
  end if;
  if new.title is distinct from old.title or new.content is distinct from old.content then
    if old.revision > 0 and (old.updated_by is distinct from actor or not exists (
      select 1 from public.document_versions v where v.document_id = old.id and v.created_at > now() - interval '5 minutes'))
    then perform private.save_version(old); end if;
    new.revision := old.revision + 1;
    new.updated_at := now();
    new.updated_by := coalesce(actor, old.updated_by);
  else
    new.revision := old.revision;
    new.updated_at := old.updated_at;
    new.updated_by := old.updated_by;
  end if;
  return new;
end $$;

create function private.set_document_author() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_by := new.owner_id; return new; end $$;
create trigger documents_set_author before insert on public.documents
  for each row execute function private.set_document_author();

-- Replies stay on their thread's document.
create function private.check_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.parent_id is not null and not exists (
    select 1 from public.document_comments c where c.id = new.parent_id and c.document_id = new.document_id and c.parent_id is null)
  then raise exception 'invalid thread' using errcode = '23503'; end if;
  return new;
end $$;
create trigger document_comments_check before insert on public.document_comments
  for each row execute function private.check_comment();

-- Keeps the current state before a restore replaces it.
create function public.snapshot_document(doc_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.documents;
begin
  if coalesce(private.document_role(doc_id), 'none') not in ('owner', 'editor') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into d from public.documents where id = doc_id for update;
  perform private.save_version(d);
end $$;

revoke all on function private.document_role(uuid), private.save_version(public.documents), private.set_document_author(),
  private.check_comment(), public.snapshot_document(uuid) from public, anon;
grant execute on function private.document_role(uuid), public.snapshot_document(uuid) to authenticated;

alter table public.document_versions enable row level security;
alter table public.document_favorites enable row level security;
alter table public.document_comments enable row level security;
alter table public.document_presence enable row level security;
revoke all on public.document_versions, public.document_favorites, public.document_comments, public.document_presence from public, anon, authenticated;

grant update (title, content, trashed_at), delete on public.documents to authenticated;
grant update (role) on public.document_shares to authenticated;
grant select on public.document_versions to authenticated;
grant select, delete on public.document_favorites to authenticated;
grant insert (document_id) on public.document_favorites to authenticated;
grant select, delete on public.document_comments to authenticated;
grant insert (document_id, parent_id, body, quote, position), update (resolved_at) on public.document_comments to authenticated;
grant select, delete on public.document_presence to authenticated;
grant insert (document_id, seen_at), update (document_id, seen_at) on public.document_presence to authenticated;

drop policy "read own or shared" on public.documents;
create policy "read own or shared" on public.documents for select to authenticated
  using (owner_id = (select auth.uid()) or private.document_role(id) is not null);
drop policy "update own" on public.documents;
create policy "update as owner or editor" on public.documents for update to authenticated
  using (owner_id = (select auth.uid()) or private.document_role(id) = 'editor')
  with check (owner_id = (select auth.uid()) or private.document_role(id) = 'editor');
create policy "owner empties trash" on public.documents for delete to authenticated
  using (owner_id = (select auth.uid()) and trashed_at is not null);

create policy "owner changes roles" on public.document_shares for update to authenticated
  using (private.is_document_owner(document_id)) with check (private.is_document_owner(document_id));

create policy "editors read history" on public.document_versions for select to authenticated
  using (private.document_role(document_id) in ('owner', 'editor'));

create policy "own favorites" on public.document_favorites for select to authenticated using (user_id = (select auth.uid()));
create policy "add favorite" on public.document_favorites for insert to authenticated
  with check (user_id = (select auth.uid()) and private.document_role(document_id) is not null);
create policy "remove favorite" on public.document_favorites for delete to authenticated using (user_id = (select auth.uid()));

create policy "read comments" on public.document_comments for select to authenticated
  using (private.document_role(document_id) is not null);
create policy "write comments" on public.document_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and private.document_role(document_id) is not null);
create policy "resolve comments" on public.document_comments for update to authenticated
  using (private.document_role(document_id) in ('owner', 'editor') or (author_id = (select auth.uid()) and private.document_role(document_id) is not null));
create policy "delete comments" on public.document_comments for delete to authenticated
  using (private.document_role(document_id) = 'owner' or (author_id = (select auth.uid()) and private.document_role(document_id) is not null));

create policy "see who is here" on public.document_presence for select to authenticated
  using (private.document_role(document_id) is not null);
create policy "announce self" on public.document_presence for insert to authenticated
  with check (user_id = (select auth.uid()) and private.document_role(document_id) is not null);
create policy "refresh self" on public.document_presence for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and private.document_role(document_id) is not null);
create policy "leave" on public.document_presence for delete to authenticated using (user_id = (select auth.uid()));

-- Replaced by private.document_role.
drop function private.has_document_share(uuid);
