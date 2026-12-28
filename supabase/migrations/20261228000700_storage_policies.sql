-- ClientFlow 07. Create the three private buckets in Storage before applying.
-- Object keys must start with the signed-in user's UUID followed by '/'.
begin;

do $$
begin
  if (select count(*) from storage.buckets
      where id in ('avatars', 'project-files', 'expense-receipts') and public is false) <> 3 then
    raise exception 'Create all three ClientFlow buckets and set each to private before continuing.';
  end if;
  if not exists (select 1 from pg_class
                 where oid = 'storage.objects'::regclass and relrowsecurity) then
    raise exception 'Storage object RLS is disabled. Check Storage configuration.';
  end if;
end;
$$;

-- Restrict even if a broader permissive policy exists. Other buckets are unaffected.
create policy cf_storage_boundary on storage.objects
as restrictive for all to public
using (
  bucket_id not in ('avatars', 'project-files', 'expense-receipts')
  or ((storage.foldername(name))[1] = (select auth.uid()::text))
)
with check (
  bucket_id not in ('avatars', 'project-files', 'expense-receipts')
  or ((storage.foldername(name))[1] = (select auth.uid()::text))
);

create policy cf_storage_select on storage.objects
for select to authenticated
using (
  bucket_id in ('avatars', 'project-files', 'expense-receipts')
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy cf_storage_insert on storage.objects
for insert to authenticated
with check (
  bucket_id in ('avatars', 'project-files', 'expense-receipts')
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy cf_storage_update on storage.objects
for update to authenticated
using (
  bucket_id in ('avatars', 'project-files', 'expense-receipts')
  and (storage.foldername(name))[1] = (select auth.uid()::text)
)
with check (
  bucket_id in ('avatars', 'project-files', 'expense-receipts')
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy cf_storage_delete on storage.objects
for delete to authenticated
using (
  bucket_id in ('avatars', 'project-files', 'expense-receipts')
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

commit;

-- Review all policies on storage.objects, including any pre-existing ones.
select policyname, permissive, cmd, roles
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;

