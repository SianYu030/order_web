-- REVIEW ONLY; do not execute before authorized identity integration.
begin;
create schema repair_notify;
revoke all on schema repair_notify from public,anon,authenticated;
create table repair_notify.devices (id uuid primary key default gen_random_uuid(),account text not null,endpoint text not null unique,p256dh text not null,auth_key text not null,enabled boolean not null default true,created_at timestamptz not null default now(),last_verified_at timestamptz,revoked_at timestamptz);
create table repair_notify.events (id uuid primary key default gen_random_uuid(),event_key text unique not null,mr text not null check(mr ~ '^MR20[0-9]{8}$'),epoch uuid not null,dept text not null,event_type text not null,created_at timestamptz not null default now(),summary text not null);
create table repair_notify.inbox (event_id uuid references repair_notify.events(id) on delete restrict,account text not null,read_at timestamptz,acknowledged_at timestamptz,primary key(event_id,account));
create table repair_notify.deliveries (id uuid primary key default gen_random_uuid(),event_id uuid not null references repair_notify.events(id),device_id uuid not null references repair_notify.devices(id),status text not null default 'pending' check(status in ('pending','sending','accepted','retry','failed','revoked')),attempts int not null default 0 check(attempts>=0),next_attempt_at timestamptz not null default now(),lease_until timestamptz,provider_accepted_at timestamptz,last_error_code text,unique(event_id,device_id));
create index on repair_notify.deliveries(status,next_attempt_at);
create index on repair_notify.inbox(account,read_at);
alter table repair_notify.devices enable row level security;
alter table repair_notify.events enable row level security;
alter table repair_notify.inbox enable row level security;
alter table repair_notify.deliveries enable row level security;
revoke all on all tables in schema repair_notify from public,anon,authenticated;
commit;
-- No client grants, no production trigger, no sender. Server adapter pending.