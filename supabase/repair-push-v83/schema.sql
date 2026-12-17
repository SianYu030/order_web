begin;
create table public.repair_push_devices_v83 (
 id uuid primary key default gen_random_uuid(), employee_id text not null, endpoint text not null unique, subscription jsonb not null, enabled boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.repair_push_events_v83 (
 id uuid primary key default gen_random_uuid(), order_no text not null, order_epoch uuid not null, event_type text not null, payload jsonb not null, created_at timestamptz not null default now(), unique(order_no,order_epoch,event_type));
create table public.repair_push_receipts_v83 (
 event_id uuid not null references public.repair_push_events_v83(id), device_id uuid not null references public.repair_push_devices_v83(id), status text not null default 'pending' check(status in ('pending','sending','accepted','failed','disabled')), attempts integer not null default 0 check(attempts>=0), next_attempt_at timestamptz not null default now(), read_at timestamptz, primary key(event_id,device_id));
alter table public.repair_push_devices_v83 enable row level security;
alter table public.repair_push_events_v83 enable row level security;
alter table public.repair_push_receipts_v83 enable row level security;
revoke all on public.repair_push_devices_v83,public.repair_push_events_v83,public.repair_push_receipts_v83 from public,anon,authenticated;
grant select,insert,update,delete on public.repair_push_devices_v83,public.repair_push_events_v83,public.repair_push_receipts_v83 to service_role;
commit;