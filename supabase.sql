create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  online boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.matchmaking (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(user_id)
);

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  white_id uuid not null references public.profiles(id),
  black_id uuid not null references public.profiles(id),
  status text not null default 'playing',
  turn text not null default 'w',
  moves jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.matchmaking enable row level security;
alter table public.games enable row level security;

create policy "Profiles are public" on public.profiles for select using (true);
create policy "Users update own profile" on public.profiles for update using (auth.uid()=id);
create policy "Users insert own profile" on public.profiles for insert with check (auth.uid()=id);
create policy "Users manage own queue entry" on public.matchmaking for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
create policy "Queue readable by users" on public.matchmaking for select using (auth.role()='authenticated');
create policy "Participants read games" on public.games for select using (auth.uid()=white_id or auth.uid()=black_id);
create policy "Participants update games" on public.games for update using (auth.uid()=white_id or auth.uid()=black_id);
create policy "Users create games" on public.games for insert with check (auth.uid()=white_id or auth.uid()=black_id);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,username)
  values (new.id,coalesce(new.raw_user_meta_data->>'username','player_'||substr(new.id::text,1,8)));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Ensure realtime change events are available for games.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='games'
  ) then
    alter publication supabase_realtime add table public.games;
  end if;
end $$;
