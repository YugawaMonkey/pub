begin;

create table if not exists public.web_service_snapshots (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  services jsonb not null check (jsonb_typeof(services) = 'array'),
  synced_at timestamptz not null
);
alter table public.web_service_snapshots enable row level security;
revoke all on table public.web_service_snapshots from public, anon, authenticated;
grant select on table public.web_service_snapshots to authenticated;
grant select, insert, update on table public.web_service_snapshots to service_role;
drop policy if exists web_service_snapshot_owner on public.web_service_snapshots;
create policy web_service_snapshot_owner on public.web_service_snapshots
  for select to authenticated using ((select auth.uid()) = owner_id);

create or replace function public.save_web_service_snapshot(
  service_owner uuid, service_rows jsonb, sync_started_at timestamptz
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  saved public.web_service_snapshots;
begin
  insert into public.web_service_snapshots as current_snapshot (owner_id, services, synced_at)
    values (service_owner, service_rows, sync_started_at)
    on conflict (owner_id) do update
      set services = excluded.services, synced_at = excluded.synced_at
      where current_snapshot.synced_at <= excluded.synced_at;
  select * into strict saved from public.web_service_snapshots where owner_id = service_owner;
  return jsonb_build_object('services', saved.services, 'synced_at', saved.synced_at);
end;
$$;
revoke all on function public.save_web_service_snapshot(uuid, jsonb, timestamptz)
  from public, anon, authenticated;
grant execute on function public.save_web_service_snapshot(uuid, jsonb, timestamptz) to service_role;

commit;
