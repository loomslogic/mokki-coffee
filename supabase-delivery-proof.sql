-- Mökki Cafe: proof of delivery (photo taken by the rider)
-- Run this ONCE in Supabase > SQL Editor > New query > Run, AFTER supabase-delivery.sql.
-- It is safe to run again: every step checks first.
--
-- What it does:
--   1. Adds proof columns to the orders table (photo path, who received it, rider GPS at hand-over).
--   2. Creates a PRIVATE storage bucket "delivery-proofs" (JPEG photos, max 1 MB each; the rider page shrinks photos to about 100 KB).
--   3. Lets only staff accounts (am_i_staff) upload and view those photos.
--      Customers and the public cannot see them.

alter table public.orders
  add column if not exists delivery_proof_path   text,
  add column if not exists delivery_received_by  text,
  add column if not exists delivered_lat         double precision,
  add column if not exists delivered_lng         double precision;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('delivery-proofs', 'delivery-proofs', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

-- if the bucket already existed from an earlier run, tighten its limit too
update storage.buckets set file_size_limit = 1048576 where id = 'delivery-proofs';

drop policy if exists "staff upload delivery proofs" on storage.objects;
create policy "staff upload delivery proofs" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'delivery-proofs' and public.am_i_staff());

drop policy if exists "staff view delivery proofs" on storage.objects;
create policy "staff view delivery proofs" on storage.objects
  for select to authenticated
  using (bucket_id = 'delivery-proofs' and public.am_i_staff());

notify pgrst, 'reload schema';
