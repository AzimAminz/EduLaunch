-- "Read a prospectus PDF": each reading of an institution's prospectus and the programmes it found (staging only;
-- an admin adds a found programme through the normal programme form, and another admin publishes it).
-- The PDF itself is not kept: only its checksum, so the same file is not read twice.

create table if not exists prospectus_run (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,               -- catalogue institution (no foreign key across services)
  file_name text not null,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  source_url text,                            -- where the admin got the PDF (recorded, never fetched)
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  requested_by uuid,
  pages integer not null default 0,
  pages_read integer not null default 0,
  found integer not null default 0,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists prospectus_run_institution_idx on prospectus_run (institution_id, started_at desc);

create table if not exists prospectus_found (
  run_id uuid not null references prospectus_run (id) on delete cascade,
  position integer not null,
  name text not null,
  level text not null check (level in ('degree', 'foundation', 'diploma', 'certificate')),
  duration_semesters integer,
  page integer not null,
  quote text not null,
  primary key (run_id, position)
);
