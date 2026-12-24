-- Clocked Out: core schema.
-- Runs unchanged on Supabase and on the local PGlite database.
-- All writes go through the application server. Clients never write directly.

-- ───────────── People ─────────────
create sequence public.employee_number_seq start 1001;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,18}$'),
  employee_number int not null unique default nextval('public.employee_number_seq'),
  job_title text not null default 'Unpaid Intern' check (char_length(job_title) between 1 and 32),
  avatar jsonb not null default '{}',
  xp int not null default 0 check (xp >= 0),
  pto_balance int not null default 0 check (pto_balance >= 0),
  streak_current int not null default 0,
  streak_best int not null default 0,
  streak_last_date date,
  play_ms bigint not null default 0,
  created_at timestamptz not null default now()
);
create unique index profiles_username_key on public.profiles (lower(username));

-- ───────────── Games & daily rotation ─────────────
create table public.games (
  id text primary key,
  name text not null,
  category text not null,
  is_active boolean not null default true,
  requires_premium boolean not null default false,
  sort int not null default 0
);

create table public.daily_challenges (
  id uuid primary key default gen_random_uuid(),
  challenge_date date not null unique,
  game_id text not null references public.games(id),
  seed text not null,
  created_at timestamptz not null default now()
);

create table public.game_attempts (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.daily_challenges(id),
  game_id text not null references public.games(id),
  profile_id uuid references public.profiles(id) on delete cascade,
  guest_id uuid,
  status text not null default 'issued' check (status in ('issued','scored','rejected','expired')),
  resumes int not null default 0,
  issued_at timestamptz not null default now(),
  submitted_at timestamptz,
  input_log jsonb,
  reject_reason text,
  flags text[] not null default '{}',
  check (profile_id is not null or guest_id is not null)
);
-- The one-official-attempt rule lives here, not in application code.
create unique index one_attempt_per_profile on public.game_attempts (challenge_id, profile_id) where profile_id is not null;
-- Claimed attempts keep their guest_id, so one browser can't mint a fresh attempt after claiming.
create unique index one_attempt_per_guest on public.game_attempts (challenge_id, guest_id) where guest_id is not null;
create index game_attempts_profile on public.game_attempts (profile_id, issued_at desc);

create table public.scores (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique references public.game_attempts(id) on delete cascade,
  game_id text not null references public.games(id),
  challenge_date date not null,
  profile_id uuid references public.profiles(id) on delete cascade,
  guest_id uuid,
  raw_score numeric not null,
  normalized int not null check (normalized between 0 and 100),
  breakdown jsonb not null default '{}',
  duration_ms int not null default 0,
  ranked boolean generated always as (profile_id is not null) stored,
  created_at timestamptz not null default now()
);
create unique index one_score_per_day on public.scores (profile_id, challenge_date) where profile_id is not null;
create index scores_daily on public.scores (challenge_date, normalized desc) where profile_id is not null;
create index scores_game on public.scores (game_id, normalized desc) where profile_id is not null;

-- ───────────── Companies (leagues) ─────────────
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 32),
  logo jsonb not null default '{"mark":0,"color":0}',
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9]{6}$'),
  commissioner_id uuid not null references public.profiles(id),
  tie_rule text not null default 'tie' check (tie_rule in ('tie','best_single','sixth_score')),
  max_members int not null default 12 check (max_members between 2 and 20),
  created_at timestamptz not null default now()
);

create table public.company_memberships (
  company_id uuid not null references public.companies(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('commissioner','member')),
  joined_at timestamptz not null default now(),
  primary key (company_id, profile_id)
);
create index memberships_profile on public.company_memberships (profile_id);

create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  number int not null,
  starts_on date not null,
  weeks int not null check (weeks between 1 and 52),
  status text not null default 'active' check (status in ('active','complete')),
  champion_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (company_id, number)
);
create unique index one_active_season on public.seasons (company_id) where status = 'active';

-- away_id null = bye. Byes never count as wins, losses or ties.
create table public.matchups (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  week int not null check (week >= 1),
  home_id uuid not null references public.profiles(id) on delete cascade,
  away_id uuid references public.profiles(id) on delete cascade,
  home_score int,
  away_score int,
  result text check (result in ('home','away','tie','bye','no_contest')),
  finalized_at timestamptz,
  unique (season_id, week, home_id),
  check (home_id is distinct from away_id)
);
create unique index matchups_away on public.matchups (season_id, week, away_id) where away_id is not null;

-- Future department (team) play. Schema only; no UI reads these yet.
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  manager_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (company_id, name)
);
create table public.department_rosters (
  season_id uuid not null references public.seasons(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  acquired_via text not null default 'assigned' check (acquired_via in ('assigned','draft','trade','waiver')),
  draft_pick int,
  primary key (season_id, profile_id)
);
create table public.department_trades (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  from_department uuid not null references public.departments(id) on delete cascade,
  to_department uuid not null references public.departments(id) on delete cascade,
  sends uuid[] not null default '{}',
  receives uuid[] not null default '{}',
  status text not null default 'proposed' check (status in ('proposed','accepted','rejected','vetoed')),
  created_at timestamptz not null default now()
);

-- ───────────── Party (Mandatory Fun) ─────────────
create table public.party_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z]{4}$'),
  game text not null default 'water-cooler',
  phase text not null default 'lobby' check (phase in ('lobby','question','reveal','final','closed')),
  round_index int not null default 0,
  total_rounds int not null default 8 check (total_rounds between 3 and 15),
  question_seconds int not null default 25 check (question_seconds between 5 and 60),
  phase_ends_at timestamptz,
  game_number int not null default 1,
  used_questions int[] not null default '{}',
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.party_participants (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.party_rooms(id) on delete cascade,
  identity uuid not null,           -- profile id or guest id; never sent to other players
  profile_id uuid references public.profiles(id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 18),
  avatar jsonb not null default '{}',
  is_host boolean not null default false,
  is_ready boolean not null default false,
  removed boolean not null default false,
  score int not null default 0,
  last_seen timestamptz not null default now(),
  seat int generated always as identity, -- join order; timestamps can tie
  joined_at timestamptz not null default now(),
  unique (room_id, identity)
);
create unique index one_host_per_room on public.party_participants (room_id) where is_host;
create table public.party_rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.party_rooms(id) on delete cascade,
  game_number int not null,
  round_index int not null,
  question_id int not null,
  majority text check (majority in ('a','b','split','none')),
  unique (room_id, game_number, round_index)
);
create table public.party_responses (
  round_id uuid not null references public.party_rounds(id) on delete cascade,
  participant_id uuid not null references public.party_participants(id) on delete cascade,
  answer text not null check (answer in ('a','b')),
  prediction text not null check (prediction in ('a','b')),
  points int not null default 0,
  submitted_at timestamptz not null default now(),
  primary key (round_id, participant_id)
);

-- ───────────── Economy ─────────────
create table public.cosmetic_items (
  id text primary key,
  slot text not null check (slot in ('background','border','nameplate','title','badge','color','texture')),
  name text not null,
  description text not null default '',
  price int not null check (price >= 0),
  requires_premium boolean not null default false,
  is_active boolean not null default true,
  sort int not null default 0,
  unique (id, slot)
);
create table public.user_inventory (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  item_id text not null references public.cosmetic_items(id),
  acquired_at timestamptz not null default now(),
  primary key (profile_id, item_id)
);
create table public.equipped_cosmetics (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  slot text not null,
  item_id text not null,
  primary key (profile_id, slot),
  foreign key (profile_id, item_id) references public.user_inventory(profile_id, item_id) on delete cascade,
  foreign key (item_id, slot) references public.cosmetic_items(id, slot)
);
-- Append-only ledger. (profile, reason, reference) makes every reward idempotent.
create table public.currency_transactions (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  amount int not null check (amount <> 0),
  reason text not null check (reason in ('daily','matchup_win','level_up','streak_7','purchase','adjustment')),
  reference text not null,
  balance_after int not null,
  created_at timestamptz not null default now(),
  unique (profile_id, reason, reference)
);

create table public.achievements (
  id text primary key,
  name text not null,
  description text not null,
  sort int not null default 0
);
create table public.profile_achievements (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id text not null references public.achievements(id),
  earned_at timestamptz not null default now(),
  primary key (profile_id, achievement_id)
);

create table public.memos (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  dedupe_key text not null,
  subject text not null,
  body text not null,
  href text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (profile_id, dedupe_key)
);

-- ───────────── Premium ─────────────
create table public.subscription_entitlements (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  product text not null default 'executive_benefits',
  status text not null default 'inactive' check (status in ('inactive','active','past_due','canceled')),
  source text not null default 'stripe' check (source in ('stripe','grant')),
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  current_period_end timestamptz,
  last_event_at timestamptz,
  updated_at timestamptz not null default now()
);
create table public.stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);
