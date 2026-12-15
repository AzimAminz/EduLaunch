-- What the admin has already seen of an institution's ePanduan updates (home page), so only new ones are shown.
create table if not exists import_seen (
  institution_code text primary key,
  keys jsonb not null,
  seen_at timestamptz not null default now()
);
