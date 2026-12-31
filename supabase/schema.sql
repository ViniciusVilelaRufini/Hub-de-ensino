-- Rode este SQL no SQL Editor do seu projeto no Supabase (https://supabase.com/dashboard).
create table if not exists public.hub_dados (
  user_id uuid not null references auth.users(id) on delete cascade,
  chave text not null,
  valor jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, chave)
);

alter table public.hub_dados enable row level security;

create policy "Cada pessoa le apenas os proprios dados"
  on public.hub_dados for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Cada pessoa salva apenas os proprios dados"
  on public.hub_dados for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Cada pessoa atualiza apenas os proprios dados"
  on public.hub_dados for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Cada pessoa apaga apenas os proprios dados"
  on public.hub_dados for delete
  to authenticated
  using ((select auth.uid()) = user_id);
