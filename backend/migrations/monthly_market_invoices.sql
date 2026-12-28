-- Apply before deploying the vendor-manager API. Requires the existing vendor tables.
begin;
alter table public.market_vendor_memberships add column if not exists offered_fee_cents integer, add column if not exists agreed_fee_cents integer, add column if not exists agreement_accepted_at timestamptz;
alter table public.market_vendor_invoices add column if not exists service_month date;
-- Populate pending legacy offers without changing any accepted agreement.
update public.market_vendor_memberships v
set offered_fee_cents = round(coalesce(v.custom_monthly_fee,m.standard_monthly_fee)::numeric * 100)
from public.farmers_markets m
where m.id=v.market_id and v.status='invited' and v.offered_fee_cents is null;

create unique index if not exists one_monthly_market_invoice
 on public.market_vendor_invoices(market_id, farmer_id, service_month)
 where service_month is not null and status <> 'draft';

-- Serialize sending with withdrawal and changes in approval or ownership.
create or replace function public.validate_market_delivery() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.status = 'sent' then
    perform 1 from public.market_vendor_memberships v
    join public.farmers_markets m on m.id = v.market_id
    where v.id = new.membership_id and v.market_id = new.market_id
      and v.farmer_id = new.farmer_id and v.status = 'active'
      and m.manager_user_id = new.created_by and m.status = 'approved'
      and v.agreed_fee_cents = new.amount_cents and new.amount_cents > 0
      and new.service_month = date_trunc('month',new.service_month)::date
      and new.service_month >= date_trunc('month',v.agreement_accepted_at at time zone 'UTC')::date
      and new.service_month <= date_trunc('month',now() at time zone 'UTC')::date
      and new.due_date >= new.service_month
    for update of v,m;
    if not found then raise exception 'Invalid monthly market delivery'; end if;
  end if;
  return new;
end $$;
drop trigger if exists check_market_delivery on public.market_vendor_invoices;
create trigger check_market_delivery before insert or update of status,service_month,amount_cents,membership_id,farmer_id,market_id
 on public.market_vendor_invoices for each row execute function public.validate_market_delivery();

-- Membership agreements and invoices are written through authenticated API routes only.
revoke insert, update, delete on public.market_vendor_memberships, public.market_vendor_invoices from anon, authenticated;
revoke select on public.market_vendor_invoices from anon, authenticated;
commit;

