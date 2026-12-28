-- ANIME TOWER - schema iniziale sicuro
-- Eseguire una sola volta nel SQL Editor del progetto Supabase.
-- Le tabelle non sono accessibili direttamente dal browser: tutte le operazioni
-- passano dalle API Next.js, che verificano un token casuale per ogni giocatore.

create extension if not exists pgcrypto;

create table if not exists public.rooms (
  code text primary key check (code ~ '^[A-F0-9]{4}-[A-F0-9]{4}$'),
  status text not null default 'waiting' check (status in ('waiting','playing','finished')),
  current_turn_seat smallint not null default 1 check (current_turn_seat in (1,2)),
  created_at timestamptz not null default now()
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references public.rooms(code) on delete cascade,
  name text not null check (char_length(name) between 1 and 24),
  seat smallint not null check (seat in (1,2)),
  token_hash text not null,
  category text,
  category_ready boolean not null default false,
  created_at timestamptz not null default now(),
  unique(room_code, seat),
  unique(id, room_code)
);

create table if not exists public.game_events (
  id bigint generated always as identity primary key,
  room_code text not null references public.rooms(code) on delete cascade,
  player_id uuid not null,
  player_name text not null,
  character jsonb,
  accepted boolean not null,
  proposal_type text not null default 'character' check (proposal_type in ('character','category')),
  category_guess text,
  created_at timestamptz not null default now(),
  constraint game_events_player_room_fk foreign key (player_id, room_code)
    references public.players(id, room_code) on delete cascade
);

alter table public.rooms enable row level security;
alter table public.players enable row level security;
alter table public.game_events enable row level security;

-- Rimuove eventuali policy permissive del prototipo precedente.
drop policy if exists "rooms readable by anon" on public.rooms;
drop policy if exists "rooms insertable by anon" on public.rooms;
drop policy if exists "players readable by anon" on public.players;
drop policy if exists "players insertable by anon" on public.players;
drop policy if exists "players updateable by anon" on public.players;
drop policy if exists "events readable by anon" on public.game_events;
drop policy if exists "events insertable by anon" on public.game_events;

-- Nessun accesso diretto ai ruoli client. Il backend usa la service role key,
-- custodita esclusivamente nelle variabili d'ambiente server di Vercel.
revoke all on public.rooms from anon, authenticated;
revoke all on public.players from anon, authenticated;
revoke all on public.game_events from anon, authenticated;
grant all on public.rooms to service_role;
grant all on public.players to service_role;
grant all on public.game_events to service_role;
grant usage, select on all sequences in schema public to service_role;

create index if not exists players_room_code_idx on public.players(room_code);
create index if not exists game_events_room_created_idx on public.game_events(room_code, created_at);


alter table public.rooms add column if not exists current_turn_seat smallint not null default 1
  check (current_turn_seat in (1,2));

create table if not exists public.pending_proposals (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique references public.rooms(code) on delete cascade,
  proposer_id uuid not null,
  responder_id uuid not null,
  proposal_type text not null default 'character' check (proposal_type in ('character','category')),
  character jsonb,
  category_guess text,
  created_at timestamptz not null default now(),
  foreign key (proposer_id, room_code) references public.players(id, room_code) on delete cascade,
  foreign key (responder_id, room_code) references public.players(id, room_code) on delete cascade,
  check (proposer_id <> responder_id)
);
alter table public.pending_proposals enable row level security;
revoke all on public.pending_proposals from anon, authenticated;
grant all on public.pending_proposals to service_role;

-- Migrazione per le proposte di categoria (sicura: non elimina i dati esistenti).
alter table public.pending_proposals add column if not exists proposal_type text not null default 'character';
alter table public.pending_proposals add column if not exists category_guess text;
alter table public.pending_proposals alter column character drop not null;
alter table public.game_events add column if not exists proposal_type text not null default 'character';
alter table public.game_events add column if not exists category_guess text;
alter table public.game_events alter column character drop not null;

-- Migrazione per "Rigioca / Esci" a fine partita.
alter table public.players add column if not exists rematch text check (rematch in ('rigioca','esci'));
