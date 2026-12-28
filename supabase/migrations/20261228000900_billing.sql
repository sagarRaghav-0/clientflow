-- ClientFlow 09. Requires invoices, invoice_summary and Clerk mapping.
begin;
create or replace function public.cf_create_draft(payload jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare
  owner_id uuid := public.cf_workspace_id();
  draft uuid;
  item jsonb;
  idx int := 0;
begin
  if owner_id is null or jsonb_typeof(payload->'items') is distinct from 'array' then
    raise exception 'Expected a workspace and line items';
  end if;
  if jsonb_array_length(payload->'items') not between 1 and 50 then
    raise exception 'Use 1 to 50 line items';
  end if;
  insert into public.invoices(user_id,client_id,project_id,title,invoice_prefix,issue_date,due_date,currency,discount_rate,tax_rate,notes)
  values(owner_id,(payload->>'client')::uuid,nullif(payload->>'project','')::uuid,
    payload->>'title',coalesce((select invoice_prefix from public.user_settings where user_id=owner_id),'INV'),
    (payload->>'issued')::date,(payload->>'due')::date,payload->>'currency',
    (payload->>'discount')::numeric,(payload->>'tax')::numeric,payload->>'notes')
  returning id into draft;
  for item in select value from jsonb_array_elements(payload->'items') loop
    insert into public.invoice_items(user_id,invoice_id,description,quantity,unit_price,position)
      values(owner_id,draft,item->>'description',(item->>'quantity')::numeric,(item->>'rate')::numeric,idx);
    idx:=idx+1;
  end loop;
  return draft;
end;
$$;
revoke all on function public.cf_create_draft(jsonb) from public,anon;
grant execute on function public.cf_create_draft(jsonb) to authenticated;

-- Serialize incoming payments on their invoice. Recheck the balance after taking the lock.
create or replace function public.cf_payment_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
declare remaining numeric;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.invoice_id::text,0));
  perform 1 from public.invoices where id=new.invoice_id and user_id=new.user_id and status='issued';
  if not found then raise exception 'Only issued invoices accept payments'; end if;
  select balance_due into remaining from public.invoice_summary where id=new.invoice_id and user_id=new.user_id;
  if remaining is null or new.amount > remaining then raise exception 'Payment exceeds outstanding balance'; end if;
  return new;
end;
$$;
drop trigger if exists cf_check_payment on public.payments;
create trigger cf_check_payment before insert on public.payments
for each row execute function public.cf_payment_guard();
notify pgrst, 'reload schema';
commit;
select to_regprocedure('public.cf_create_draft(jsonb)') is not null as draft_ready;
