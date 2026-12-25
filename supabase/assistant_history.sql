-- 52-AI-Assistant-Page: history of the AI legal assistant (one row per question + answer)
-- Run once in the NEW Supabase project (qllexritjiuwofqpnnbg), after rag_database.sql (task 49).
-- Rows are written only by insaf-backend (POST /ask, secret key).
-- Each logged-in user (or lawyer) can read and delete only their own rows. Safe to run again.

create table if not exists public.assistant_questions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  question text not null check (char_length(question) between 3 and 500),
  answer text not null,
  note text not null default '',
  sources jsonb not null default '[]',   -- [{short_name, section, title, amended_up_to, source_url}]
  lawyers jsonb not null default '[]',   -- [{user_id, full_name, city, specializations}]
  created_at timestamptz not null default now()
);

create index if not exists assistant_questions_user_idx on public.assistant_questions (user_id, created_at desc);

alter table public.assistant_questions enable row level security;

drop policy if exists "read own questions" on public.assistant_questions;
create policy "read own questions" on public.assistant_questions
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "delete own questions" on public.assistant_questions;
create policy "delete own questions" on public.assistant_questions
  for delete to authenticated using (user_id = auth.uid());

-- no insert / update policy: users can't write or change answers themselves
grant select, delete on public.assistant_questions to authenticated;
grant select, insert, update, delete on public.assistant_questions to service_role;
