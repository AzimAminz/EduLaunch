-- Ask AI (RAG): what EduLaunch knows, as short passages with their source, and the questions asked.

-- Published, admin-approved catalogue facts (programmes, entry requirements, MASCO careers), rebuilt from the
-- catalogue service. Never a draft. 768 dimensions fits EmbeddingGemma 300M.
create table if not exists knowledge_chunk (
  id uuid primary key default gen_random_uuid(),
  source_kind text not null check (source_kind in ('programme', 'institution', 'career')),
  source_key text not null,                 -- programme id or MASCO unit group code
  part integer not null default 0,
  title text not null,
  url text not null,                        -- the EduLaunch page (or eMASCO page) a student can open
  official_url text,                        -- the official source the facts come from
  chunk_text text not null,
  embedding extensions.vector(768),
  search tsvector generated always as (to_tsvector('simple', title || ' ' || chunk_text)) stored,
  updated_at timestamptz not null default now(),
  unique (source_kind, source_key, part)
);
create index if not exists knowledge_chunk_search_idx on knowledge_chunk using gin (search);
create index if not exists knowledge_chunk_embedding_idx on knowledge_chunk using hnsw (embedding extensions.vector_cosine_ops);

-- One row per rebuild, so admins can see when the knowledge was last refreshed.
create table if not exists knowledge_build (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  chunks integer,
  error text
);

-- Questions asked, for evaluation: no account id is stored with them.
create table if not exists ask_log (
  id uuid primary key default gen_random_uuid(),
  asked_at timestamptz not null default now(),
  lang text not null,
  question text not null,
  source_keys text[] not null default '{}',
  grounded boolean not null,
  latency_ms integer not null
);
