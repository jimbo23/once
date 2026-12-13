-- Once: Digital Disposable Camera
-- Re-run for existing events to enable host settings and atomic shot limits.

create table if not exists guests (
  id text primary key,
  name text not null,
  joined_at timestamptz not null default now()
);

create table if not exists photos (
  id text primary key,
  url text not null,
  guest_id text not null references guests(id),
  guest_name text not null,
  captured_at timestamptz not null default now()
);

-- Existing rows belong to the original deployment. For a fork, substitute its original host before upgrading.
alter table guests add column if not exists event_host text not null default 'once-pink.vercel.app';
alter table photos add column if not exists event_host text not null default 'once-pink.vercel.app';

create index if not exists idx_guests_event on guests(event_host);
create index if not exists idx_photos_event on photos(event_host, captured_at, id);
create index if not exists idx_photos_guest_id on photos(guest_id);

create table if not exists event_settings (
  event_host text primary key,
  config jsonb not null
);

-- Only the server's service role should have direct access, including before reveal.
alter table guests enable row level security;
alter table photos enable row level security;
alter table event_settings enable row level security;

-- Two tabs may submit the last frame at the same time. Serialize on the guest.
create or replace function enforce_roll_limit() returns trigger
language plpgsql set search_path = public as $$
declare
  shot_limit integer;
begin
  perform 1 from guests where id = new.guest_id and event_host = new.event_host for update;
  if not found then raise exception 'Unknown roll'; end if;
  select (config->>'shots')::integer into shot_limit from event_settings where event_host = new.event_host;
  if (select count(*) from photos where guest_id = new.guest_id) >= coalesce(shot_limit, 20) then
    raise exception 'Roll full';
  end if;
  return new;
end;
$$;

create or replace trigger enforce_roll_limit before insert on photos
for each row execute function enforce_roll_limit();
