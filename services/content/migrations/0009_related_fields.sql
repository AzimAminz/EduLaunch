-- The other fields of study a diploma, certificate, skills course or Kolej Vokasional course also prepares for, besides
-- the one it belongs to ("Diploma Sains Komputer": software engineering, cyber security). Worked out once by the AI,
-- corrected by an admin when it is wrong. By name: a programme renamed or new is looked at again.
create table if not exists related_field (
  kind text not null check (kind in ('programme', 'course')),
  name text not null,
  field_keys text[] not null,                 -- empty: none
  method text not null check (method in ('ai', 'admin')),
  decided_at timestamptz not null default now(),
  primary key (kind, name)
);
