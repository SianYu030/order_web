-- Applied to shared Supabase project as isolated test table only.
create table public.repair_webpush_pilot_invites_v2 (
 token_hash text primary key check(token_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 public_key text, private_key text,
 subscription_hash text,
 attempts integer not null default 0 check(attempts between 0 and 3),
 last_attempt_at timestamptz, last_accepted_at timestamptz,
 check(expires_at > created_at),
 check((public_key is null) = (private_key is null))
);
alter table public.repair_webpush_pilot_invites_v2 enable row level security;
revoke all on public.repair_webpush_pilot_invites_v2 from public, anon, authenticated;
grant select,insert,update,delete on public.repair_webpush_pilot_invites_v2 to service_role;
comment on table public.repair_webpush_pilot_invites_v2 is 'Isolated synthetic Web Push test invitations only; no production work orders. Short-lived per-invite VAPID keys. Service role only.';
