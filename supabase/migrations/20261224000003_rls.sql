-- Row-level security. The app server connects with a privileged role and does
-- its own checks; these policies are what protects data reached with the public
-- anon key. Default is deny: a table with no policy is invisible to clients.

create function public.is_company_member(p_company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.company_memberships
                 where company_id = p_company and profile_id = (select auth.uid()))
$$;
revoke all on function public.is_company_member(uuid) from public, anon;
grant execute on function public.is_company_member(uuid) to authenticated;

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from anon, authenticated', t.tablename);
    execute format('grant all on public.%I to service_role', t.tablename);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;

-- Public catalogues
grant select on public.games, public.cosmetic_items, public.achievements to anon, authenticated;
create policy catalogue_read on public.games for select to anon, authenticated using (is_active);
create policy catalogue_read on public.cosmetic_items for select to anon, authenticated using (is_active);
create policy catalogue_read on public.achievements for select to anon, authenticated using (true);

-- Own records, read-only
grant select on public.profiles, public.scores, public.user_inventory, public.equipped_cosmetics,
  public.currency_transactions, public.profile_achievements, public.memos to authenticated;
create policy own_read on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy own_read on public.scores for select to authenticated using (profile_id = (select auth.uid()));
create policy own_read on public.user_inventory for select to authenticated using (profile_id = (select auth.uid()));
create policy own_read on public.equipped_cosmetics for select to authenticated using (profile_id = (select auth.uid()));
create policy own_read on public.currency_transactions for select to authenticated using (profile_id = (select auth.uid()));
create policy own_read on public.profile_achievements for select to authenticated using (profile_id = (select auth.uid()));
create policy own_read on public.memos for select to authenticated using (profile_id = (select auth.uid()));
-- Entitlement status only; Stripe identifiers stay server-side.
grant select (profile_id, product, status, current_period_end) on public.subscription_entitlements to authenticated;
create policy own_read on public.subscription_entitlements for select to authenticated using (profile_id = (select auth.uid()));

-- Company records, visible to members
grant select on public.companies, public.company_memberships, public.seasons, public.matchups,
  public.departments to authenticated;
create policy member_read on public.companies for select to authenticated using (public.is_company_member(id));
create policy member_read on public.company_memberships for select to authenticated using (public.is_company_member(company_id));
create policy member_read on public.seasons for select to authenticated using (public.is_company_member(company_id));
create policy member_read on public.departments for select to authenticated using (public.is_company_member(company_id));
create policy member_read on public.matchups for select to authenticated using (
  exists (select 1 from public.seasons s where s.id = season_id and public.is_company_member(s.company_id)));

-- Deliberately no policies: daily_challenges (seeds), game_attempts, party_* (secret
-- answers), stripe_events, department_rosters, department_trades.
