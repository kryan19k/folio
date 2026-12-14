-- Images live beside the document, so autosaves and versions stay small.
create table public.document_images (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  mime text not null check (mime in ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
  data text not null check (octet_length(data) <= 2800000),
  created_at timestamptz not null default now()
);
create index document_images_idx on public.document_images (document_id);
alter table public.document_images enable row level security;
revoke all on public.document_images from public, anon, authenticated;
grant select, insert (document_id, mime, data) on public.document_images to authenticated;
create policy "read images" on public.document_images for select to authenticated
  using (private.document_role(document_id) is not null);
create policy "editors add images" on public.document_images for insert to authenticated
  with check (private.document_role(document_id) in ('owner', 'editor'));
