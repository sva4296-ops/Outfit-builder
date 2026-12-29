begin;

-- One row for every garment, saved outfit and mannequin. The phone decides what `data` looks like.
create table public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('items', 'outfits', 'profile')),
  id text not null,
  data jsonb, -- null once deleted, so that other phones delete it too
  changed_at bigint not null, -- milliseconds, from the phone
  primary key (user_id, kind, id)
);

alter table public.records enable row level security;
revoke all on public.records from anon, authenticated;
grant select, insert, update on public.records to authenticated;

create policy "Read own records" on public.records
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Add own records" on public.records
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Change own records" on public.records
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- A phone that was offline must not overwrite a newer change made on another one.
create function public.skip_older_record() returns trigger
  language plpgsql set search_path = ''
  as $$ begin return null; end $$;
revoke execute on function public.skip_older_record() from public, anon, authenticated;

create trigger skip_older_record before update on public.records
  for each row when (new.changed_at < old.changed_at) execute function public.skip_older_record();

-- Private photos, each account in a folder named after its id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('clothes', 'clothes', false, 10485760, array['image/png']);

create policy "Own clothes photos" on storage.objects
  for all to authenticated
  using (bucket_id = 'clothes' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'clothes' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
