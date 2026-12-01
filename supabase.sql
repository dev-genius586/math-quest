-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run
create table if not exists players (
  code text primary key,
  name text,
  data jsonb,
  updated_at timestamptz default now()
);
create table if not exists scores (
  board text,
  name text,
  score int,
  f int,
  dif text,
  d date default current_date,
  primary key (board, name)
);
-- lock both tables so only your server (service_role key) can touch them
alter table players enable row level security;
alter table scores enable row level security;
