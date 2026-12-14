-- Live co-editing, and page setup (paper, margins, header and footer).

alter table public.documents
  add column collab_state text check (length(collab_state) <= 3000000),
  add column collab_epoch integer not null default 0,
  add column live_key uuid not null default gen_random_uuid(),
  add column page jsonb check (page is null or (jsonb_typeof(page) = 'object' and length(page::text) <= 4000));
create unique index documents_live_key_idx on public.documents (live_key);
grant update (collab_state, page) on public.documents to authenticated;

-- collab_state is the Yjs history behind content. A write that changes content without it
-- starts a new epoch, and open editors reload rather than mix two histories.
create or replace function private.advance_document_revision() returns trigger
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  new.id := old.id;
  new.owner_id := old.owner_id;
  new.created_at := old.created_at;
  new.collab_epoch := old.collab_epoch;
  if new.trashed_at is distinct from old.trashed_at then
    if actor is not null and actor <> old.owner_id then
      raise exception 'only the owner can trash a document' using errcode = '42501';
    end if;
    new.live_key := gen_random_uuid();
  end if;
  if new.content is distinct from old.content and new.collab_state is not distinct from old.collab_state then
    new.collab_state := null;
    new.collab_epoch := old.collab_epoch + 1;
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

-- The live channel is named after live_key. Realtime checks access only when someone joins,
-- so losing access changes the name and leaves them on a silent channel.
create function private.rotate_live_key() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' or new.role is distinct from old.role then
    update public.documents set live_key = gen_random_uuid() where id = old.document_id;
  end if;
  return null;
end $$;
create trigger document_shares_rotate_key after update or delete on public.document_shares
  for each row execute function private.rotate_live_key();

create function private.live_role(topic text) returns text
language sql stable security definer set search_path = '' as $$
  select private.document_role(d.id) from public.documents d
  where topic ~ '^doc:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' and d.live_key::text = substr(topic, 5)
$$;
revoke all on function private.rotate_live_key(), private.live_role(text) from public, anon;
grant execute on function private.live_role(text) to authenticated;

create policy "folio members listen" on realtime.messages for select to authenticated
  using (extension = 'broadcast' and private.live_role((select realtime.topic())) is not null);
create policy "folio editors send" on realtime.messages for insert to authenticated
  with check (extension = 'broadcast' and private.live_role((select realtime.topic())) in ('owner', 'editor'));
