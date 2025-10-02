-- Prompt Playground schema
create table if not exists public.prompt_runs (
  id uuid primary key,
  created_at timestamptz default now(),
  name text,
  model text not null,
  temperature float8
);

create table if not exists public.inputs (
  id uuid primary key,
  run_id uuid references public.prompt_runs(id) on delete cascade,
  text text not null
);

create table if not exists public.prompts (
  id uuid primary key,
  run_id uuid references public.prompt_runs(id) on delete cascade,
  name text not null,
  template text not null
);

create table if not exists public.responses (
  id uuid primary key,
  run_id uuid references public.prompt_runs(id) on delete cascade,
  input_id uuid references public.inputs(id) on delete cascade,
  prompt_id uuid references public.prompts(id) on delete cascade,
  output_text text,
  usage_json jsonb,
  metrics_json jsonb,
  created_at timestamptz default now()
);

create index if not exists responses_run_idx on public.responses(run_id);



