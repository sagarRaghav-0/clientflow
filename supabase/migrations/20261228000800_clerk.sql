-- Apply once, after 01-07. Supabase must trust your Clerk instance.
begin;
-- Preserve existing UUIDs and their deletion cascade for native accounts.
alter table public.profiles
  add column clerk_issuer text,
  add column clerk_subject text,
  add constraint cf_identity_pair check ((clerk_issuer is null) = (clerk_subject is null)),
  add constraint cf_identity_unique unique(clerk_issuer,clerk_subject);
alter table public.profiles add column native_id uuid generated always as
  (case when clerk_subject is null then id end) stored;
alter table public.profiles add constraint cf_native_user foreign key(native_id)
  references auth.users(id) on delete cascade;
alter table public.profiles drop constraint profiles_id_fkey;
revoke insert,update on public.profiles from anon,authenticated;
grant update(full_name,avatar_url,phone,business_name,profession,bio,website,address,city,state,country,postal_code,tax_id)
  on public.profiles to authenticated;

-- Only a verified Clerk token can claim a new workspace. Never match on email.
create function public.cf_ensure_workspace() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  claims jsonb := auth.jwt();
  issuer text := claims->>'iss';
  subject text := claims->>'sub';
  uid uuid;
begin
  if coalesce(issuer,'') !~ '^https://[^/]+$' or coalesce(subject,'') !~ '^user_[a-zA-Z0-9]+$'
     or (claims->>'role') is distinct from 'authenticated' then
    raise exception 'Expected a Clerk session';
  end if;
  select id into uid from public.profiles where clerk_issuer=issuer and clerk_subject=subject;
  if uid is null then
    insert into public.profiles(id,clerk_issuer,clerk_subject)
      values(gen_random_uuid(),issuer,subject)
      on conflict(clerk_issuer,clerk_subject) do nothing;
    select id into strict uid from public.profiles where clerk_issuer=issuer and clerk_subject=subject;
    insert into public.user_settings(user_id) values(uid) on conflict do nothing;
  end if;
  return uid;
end;
$$;
revoke all on function public.cf_ensure_workspace() from public,anon;
grant execute on function public.cf_ensure_workspace() to authenticated;

-- Old UUID sessions cannot access these workspaces. Missing identities return NULL.
create function public.cf_workspace_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.profiles
  where clerk_issuer=(auth.jwt()->>'iss') and clerk_subject=(auth.jwt()->>'sub')
    and (auth.jwt()->>'role')='authenticated'
$$;
revoke all on function public.cf_workspace_id() from public;
grant execute on function public.cf_workspace_id() to anon,authenticated;

-- Preserve the original roles, operations, draft checks and restrictive policy.
do $$
declare
  p record;
  n int := 0;
  t text;
begin
  for p in select * from pg_policies where
    (schemaname='public' and tablename in
      ('profiles','user_settings','clients','communications','projects','tasks','attachments',
       'invoices','invoice_items','payments','expenses','leads','proposals','activities','notifications'))
    or (schemaname='storage' and tablename='objects' and policyname in
      ('cf_storage_boundary','cf_storage_insert','cf_storage_select','cf_storage_update','cf_storage_delete'))
  loop
    if position('auth.uid()' in concat(p.qual,p.with_check))=0 then
      raise exception 'Unexpected policy: %.%',p.tablename,p.policyname;
    end if;
    execute format('alter policy %I on %I.%I',p.policyname,p.schemaname,p.tablename)
      || coalesce(' using ('||replace(p.qual,'auth.uid()','public.cf_workspace_id()')||')','')
      || coalesce(' with check ('||replace(p.with_check,'auth.uid()','public.cf_workspace_id()')||')','');
    n := n+1;
  end loop;
  if n<>47 then raise exception 'Expected 47 policies, found %. Review before continuing.',n; end if;
  foreach t in array array['clients','communications','projects','tasks','attachments','invoices',
    'invoice_items','payments','expenses','leads','proposals'] loop
    execute format('alter table public.%I alter column user_id set default public.cf_workspace_id()',t);
  end loop;
end;
$$;
notify pgrst,'reload schema';
commit;
select count(*) as migrated_policies from pg_policies
where concat(qual,with_check) like '%cf_workspace_id()%';
