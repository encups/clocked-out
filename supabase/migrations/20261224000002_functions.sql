-- Atomic economy operations. Callable by the server role only.

create function public.award_pto(p_profile uuid, p_amount int, p_reason text, p_reference text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_balance int;
begin
  if p_amount <= 0 then raise exception 'award must be positive'; end if;
  select pto_balance into v_balance from public.profiles where id = p_profile for update;
  if not found then raise exception 'unknown profile'; end if;
  insert into public.currency_transactions (profile_id, amount, reason, reference, balance_after)
  values (p_profile, p_amount, p_reason, p_reference, v_balance + p_amount)
  on conflict (profile_id, reason, reference) do nothing;
  if not found then return false; end if;
  update public.profiles set pto_balance = v_balance + p_amount where id = p_profile;
  return true;
end $$;

-- Returns: ok | owned | insufficient | unavailable | premium
create function public.purchase_item(p_profile uuid, p_item text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_balance int; v_price int; v_premium boolean;
begin
  select pto_balance into v_balance from public.profiles where id = p_profile for update;
  if not found then raise exception 'unknown profile'; end if;
  select price, requires_premium into v_price, v_premium
    from public.cosmetic_items where id = p_item and is_active;
  if not found then return 'unavailable'; end if;
  if exists (select 1 from public.user_inventory where profile_id = p_profile and item_id = p_item) then
    return 'owned';
  end if;
  if v_premium and not exists (
    select 1 from public.subscription_entitlements
    where profile_id = p_profile and status = 'active'
      and (current_period_end is null or current_period_end > now())
  ) then return 'premium'; end if;
  if v_balance < v_price then return 'insufficient'; end if;
  if v_price > 0 then
    insert into public.currency_transactions (profile_id, amount, reason, reference, balance_after)
    values (p_profile, -v_price, 'purchase', p_item, v_balance - v_price);
    update public.profiles set pto_balance = v_balance - v_price where id = p_profile;
  end if;
  insert into public.user_inventory (profile_id, item_id) values (p_profile, p_item);
  return 'ok';
end $$;

-- The ledger is append-only, for every role. Account deletion still cascades.
create function public.forbid_ledger_update() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'currency_transactions is append-only'; end $$;
create trigger ledger_immutable before update on public.currency_transactions
  for each row execute function public.forbid_ledger_update();

revoke all on function public.award_pto(uuid, int, text, text) from public, anon, authenticated;
revoke all on function public.purchase_item(uuid, text) from public, anon, authenticated;
grant execute on function public.award_pto(uuid, int, text, text) to service_role;
grant execute on function public.purchase_item(uuid, text) to service_role;
