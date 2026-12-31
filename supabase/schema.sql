-- Rode este SQL no SQL Editor do seu projeto no Supabase (https://supabase.com/dashboard).
create table if not exists public.hub_dados (
  user_id uuid not null references auth.users(id) on delete cascade,
  chave text not null,
  valor jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, chave)
);

alter table public.hub_dados enable row level security;

create policy "Cada pessoa lê apenas os próprios dados"
  on public.hub_dados for select
  using (auth.uid() = user_id);

create policy "Cada pessoa salva apenas os próprios dados"
  on public.hub_dados for insert
  with check (auth.uid() = user_id);

create policy "Cada pessoa atualiza apenas os próprios dados"
  on public.hub_dados for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Cada pessoa apaga apenas os próprios dados"
  on public.hub_dados for delete
  using (auth.uid() = user_id);
