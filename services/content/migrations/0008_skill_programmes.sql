-- Skills programmes (SKM, DKM, DLKM) that JPK's accredited centres offer, read from MySPIKE's public list, and the
-- field of study each course belongs to (worked out by the AI, corrected by an admin when it is wrong).

create table if not exists skill_run (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  requested_by uuid,                          -- null when the service read it by itself
  pages integer not null default 0,
  pages_read integer not null default 0,
  found integer not null default 0,
  added integer not null default 0,           -- programmes that were not in the list before
  removed integer not null default 0,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

-- One reading at a time.
create unique index if not exists skill_run_running on skill_run ((true)) where status = 'running';

-- The list as last read in full; a reading that fails leaves it as it was. One row per course and level: the same
-- course under an older and a newer standard is one thing to a student.
create table if not exists skill_programme (
  name text not null,
  level integer not null check (level between 1 and 5),
  codes text[] not null,                      -- NOSS codes, "TA-011-2:2012"
  centres integer not null check (centres > 0),
  primary key (name, level)
);

-- MSIC 2008 group of each NOSS, as MySPIKE's NOSS list gives it: what tells the AI which industry a course is in.
create table if not exists noss_industry (
  code text primary key,
  division text not null,                     -- "25"
  industry text not null                      -- "259-Manufacture of other fabricated metal products; ..."
);

-- By name, so a course keeps its field when its code gets a new year. `field_key` null: no field of study fits.
create table if not exists course_field (
  name text primary key,
  field_key text,
  method text not null check (method in ('ai', 'admin')),
  decided_at timestamptz not null default now()
);
