-- =====================================================================
-- Chef Identity Hospitality Academy (CIHA): Supabase / Postgres schema
--
-- Run this once in the Supabase dashboard: SQL Editor -> New query ->
-- paste this file -> Run. It is safe to run again (idempotent).
--
-- Mirrors the original file-based store:
--   draft.json / published.json  -> ciha_content (one row per slot)
--   history/<id>.json + index    -> ciha_history
--   audit.jsonl                  -> ciha_audit
--   uploads/                     -> ciha_media (files live in Vercel Blob)
--   in-memory sessions/throttle  -> ciha_sessions / ciha_login_throttle
--   admin password hash          -> ciha_config
--
-- Every table has Row Level Security enabled with NO policies, and the
-- anon/authenticated roles have no grants: only the server (service-role
-- key, never sent to the browser) can read or write.
-- =====================================================================

-- ---------- Site content: the draft and the live (published) version ----------
create table if not exists public.ciha_content (
  slot        text primary key check (slot in ('draft', 'published')),
  content     jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  text not null
);

-- ---------- Version history: every published version (last 100 kept) ----------
create table if not exists public.ciha_history (
  id          text primary key check (id ~ '^[A-Za-z0-9_-]+$'),
  content     jsonb not null,
  created_at  timestamptz not null default now(),
  created_by  text not null,
  note        text not null default ''
);
create index if not exists ciha_history_created_at_idx on public.ciha_history (created_at desc, id desc);

-- ---------- Activity log ----------
create table if not exists public.ciha_audit (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor       text not null,
  action      text not null,
  detail      text not null default '',
  import_key  text unique            -- set only for rows imported by scripts/migrate.js (makes re-runs safe)
);
create index if not exists ciha_audit_at_idx on public.ciha_audit (at desc, id desc);

-- ---------- Media library (uploaded images; the bytes live in Vercel Blob) ----------
create table if not exists public.ciha_media (
  name          text primary key check (name ~ '^[a-z0-9-]+\.(jpg|png|webp|gif)$'),
  url           text not null unique check (url ~ '^https://'),
  pathname      text not null unique,
  size          bigint not null check (size > 0 and size <= 8388608),
  content_type  text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  created_at    timestamptz not null default now(),
  created_by    text not null
);
create index if not exists ciha_media_created_at_idx on public.ciha_media (created_at desc);

-- ---------- Admin sessions (SHA-256 of the cookie token, never the token itself) ----------
create table if not exists public.ciha_sessions (
  token_hash  text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index if not exists ciha_sessions_expires_at_idx on public.ciha_sessions (expires_at);

-- ---------- Sign-in throttling (keys: 'ip:<sha256 of IP>' and 'global') ----------
create table if not exists public.ciha_login_throttle (
  key           text primary key,
  count         integer not null default 0,
  window_start  timestamptz not null default now(),
  locked_until  timestamptz
);

-- ---------- Server configuration (bcrypt hash of ADMIN_PASSWORD) ----------
create table if not exists public.ciha_config (
  key         text primary key,
  value       text not null,
  updated_at  timestamptz not null default now()
);

-- ---------- Lock the tables down: server (service_role) only ----------
do $$
declare t text;
begin
  foreach t in array array['ciha_content','ciha_history','ciha_audit','ciha_media','ciha_sessions','ciha_login_throttle','ciha_config'] loop
    execute format('alter table public.%I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on table public.%I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on table public.%I from authenticated', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant select, insert, update, delete on table public.%I to service_role', t);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage, select on sequence public.ciha_audit_id_seq to service_role;
  end if;
end $$;

-- =====================================================================
-- Functions (each runs as one transaction)
-- =====================================================================

-- Seed the site with the default content if it has never been set up.
-- Returns true when it seeded, false when content already existed.
create or replace function public.ciha_seed(p_content jsonb, p_history_id text)
returns boolean
language plpgsql
set search_path = public
as $$
declare n integer;
begin
  insert into ciha_content (slot, content, updated_by) values ('published', p_content, 'system')
    on conflict (slot) do nothing;
  get diagnostics n = row_count;
  insert into ciha_content (slot, content, updated_at, updated_by)
    select 'draft', content, updated_at, updated_by from ciha_content where slot = 'published'
    on conflict (slot) do nothing;
  if n > 0 then
    insert into ciha_history (id, content, created_by, note)
      values (p_history_id, p_content, 'system', 'Initial content')
      on conflict (id) do nothing;
  end if;
  return n > 0;
end $$;

-- Publish the draft: copy it to the live slot, record a history version and
-- keep only the newest p_max versions. Atomic.
create or replace function public.ciha_publish(p_user text, p_note text, p_history_id text, p_max integer default 100)
returns jsonb
language plpgsql
set search_path = public
as $$
declare d ciha_content%rowtype;
declare ts timestamptz := now();
begin
  select * into d from ciha_content where slot = 'draft' for update;
  if not found then raise exception 'There is no draft to publish.'; end if;
  insert into ciha_content (slot, content, updated_at, updated_by) values ('published', d.content, ts, p_user)
    on conflict (slot) do update set content = excluded.content, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  insert into ciha_history (id, content, created_at, created_by, note) values (p_history_id, d.content, ts, p_user, p_note);
  delete from ciha_history where id in (
    select id from ciha_history order by created_at desc, id desc offset greatest(p_max, 1)
  );
  return jsonb_build_object('updatedAt', ts, 'updatedBy', p_user);
end $$;

-- True if this IP (or the whole site) is currently locked out of sign-in.
create or replace function public.ciha_login_locked(p_ip_key text)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1 from ciha_login_throttle
    where key in (p_ip_key, 'global') and locked_until is not null and locked_until > now()
  );
$$;

-- Record one failed sign-in. Same rules as the original server:
--   p_max_ip wrong passwords from one IP      -> that IP locked for p_lock_seconds
--   p_max_global failures site-wide in window -> everyone locked for p_lock_seconds
create or replace function public.ciha_login_failure(p_ip_key text, p_max_ip integer, p_max_global integer, p_lock_seconds integer)
returns void
language plpgsql
set search_path = public
as $$
declare lock_len interval := make_interval(secs => p_lock_seconds);
begin
  insert into ciha_login_throttle as t (key, count, window_start) values (p_ip_key, 1, now())
    on conflict (key) do update set count = t.count + 1;
  update ciha_login_throttle set locked_until = now() + lock_len, count = 0
    where key = p_ip_key and count >= p_max_ip;

  insert into ciha_login_throttle as t (key, count, window_start) values ('global', 1, now())
    on conflict (key) do update set
      count = case when now() - t.window_start > lock_len then 1 else t.count + 1 end,
      window_start = case when now() - t.window_start > lock_len then now() else t.window_start end;
  update ciha_login_throttle set locked_until = now() + lock_len, count = 0, window_start = now()
    where key = 'global' and count >= p_max_global;
end $$;

-- Functions: server only.
do $$
declare f text;
begin
  foreach f in array array[
    'public.ciha_seed(jsonb, text)',
    'public.ciha_publish(text, text, text, integer)',
    'public.ciha_login_locked(text)',
    'public.ciha_login_failure(text, integer, integer, integer)'
  ] loop
    execute format('revoke all on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', f); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function %s from authenticated', f); end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then execute format('grant execute on function %s to service_role', f); end if;
  end loop;
end $$;

-- Ask the Supabase Data API (PostgREST) to pick up the new tables/functions now.
notify pgrst, 'reload schema';
