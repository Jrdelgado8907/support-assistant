-- Support assistant schema. Runs unchanged on PGlite (local) and Supabase/Postgres.
create extension if not exists vector;

-- One FAQ = one approved answer (ES + EN), reachable by many phrasings.
create table if not exists faqs (
  id          text primary key,
  answer_es   text not null,
  answer_en   text not null,
  tags        text[] not null default '{}',
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Each way a person may ask the question, with its embedding (bge-m3 = 1024 dims).
create table if not exists faq_phrasings (
  id         bigserial primary key,
  faq_id     text not null references faqs(id) on delete cascade,
  lang       text not null check (lang in ('es', 'en')),
  text       text not null,
  embedding  vector(1024) not null,
  created_at timestamptz not null default now(),
  unique (faq_id, lang, text)
);
create index if not exists faq_phrasings_embedding_idx
  on faq_phrasings using hnsw (embedding vector_cosine_ops);

create table if not exists tickets (
  id               bigserial primary key,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  source           text not null check (source in ('web', 'slack', 'api')),
  user_ref         text,
  lang             text not null check (lang in ('es', 'en')),
  kind             text not null check (kind in ('question', 'problem')),
  message          text not null,
  title            text not null,
  status           text not null default 'open' check (status in ('open', 'in_progress', 'closed')),
  suggested_faq_id text references faqs(id) on delete set null,
  score            real,
  resolution       text,
  slack_channel    text,
  slack_ts         text
);
create index if not exists tickets_status_idx on tickets (status, created_at desc);

-- Every question asked and what the assistant decided: the raw material for evals.
create table if not exists interactions (
  id         bigserial primary key,
  created_at timestamptz not null default now(),
  source     text not null,
  lang       text not null,
  message    text not null,
  decision   text not null,
  faq_id     text,
  score      real,
  ticket_id  bigint references tickets(id) on delete set null
);

-- On Supabase: no policies = the public anon key can read nothing.
-- The server talks to the database directly with DATABASE_URL.
alter table faqs enable row level security;
alter table faq_phrasings enable row level security;
alter table tickets enable row level security;
alter table interactions enable row level security;
