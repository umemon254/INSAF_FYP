-- INSAF FYP-II, task 49: database for the AI Legal Assistant (RAG).
-- Run in the NEW (FYP-2) Supabase project: SQL Editor > New query > paste > Run.
-- Safe to run more than once.

-- 1. pgvector: lets Postgres store embeddings and find the closest ones
create extension if not exists vector with schema extensions;

-- 2. One row per chunk of a law section (filled by the 50-RAG-Load-Data script).
--    A long section is split into parts; every part keeps the section's details.
create table if not exists public.legal_chunks (
  id            text primary key,          -- e.g. peca_2016-s26A or peca_2016-s26A-p2
  section_id    text not null,             -- id of the section in legal_sections.jsonl
  law_id        text not null,
  law_title     text not null,
  short_name    text not null,             -- used in citations, e.g. "PECA 2016"
  act_no        text,
  amended_up_to text,
  area_of_law   text,                      -- matches INSAF lawyer specializations
  chapter       text,
  section       text not null,
  title         text,
  keywords      text,
  text          text not null,
  source_url    text,
  embedding     extensions.vector(768) not null,   -- Gemini gemini-embedding-001, 768 numbers
  created_at    timestamptz not null default now()
);

-- fast closest-match search (cosine distance)
create index if not exists legal_chunks_embedding_idx
  on public.legal_chunks using hnsw (embedding extensions.vector_cosine_ops);

-- 3. Only the backend (secret key) reads and writes this table.
--    RLS on + no policies = the website (anon / logged-in users) cannot touch it directly.
alter table public.legal_chunks enable row level security;

-- 4. Search: give a question's embedding, get the closest chunks back.
--    similarity: 1 = same meaning, 0 = unrelated.
create or replace function public.match_legal_chunks(query_embedding extensions.vector(768), match_count int default 5)
returns table (
  id text, section_id text, short_name text, law_title text, amended_up_to text, area_of_law text,
  section text, title text, text text, source_url text, similarity float
)
language sql stable
set search_path = public, extensions
as $$
  select c.id, c.section_id, c.short_name, c.law_title, c.amended_up_to, c.area_of_law,
         c.section, c.title, c.text, c.source_url,
         1 - (c.embedding <=> query_embedding) as similarity
  from legal_chunks c
  order by c.embedding <=> query_embedding
  limit match_count
$$;

-- only the backend may call the search
revoke execute on function public.match_legal_chunks(extensions.vector, int) from public, anon, authenticated;
grant execute on function public.match_legal_chunks(extensions.vector, int) to service_role;
grant select, insert, update, delete on public.legal_chunks to service_role;
