-- Storage buckets and policies.
-- Path convention: <seller_id>/<product_id>/<file> for product files,
-- <user_id>/<file> for seller verification documents.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('product-images', 'product-images', true, 5242880,
    array['image/jpeg', 'image/png', 'image/webp']),
  ('product-previews', 'product-previews', true, 20971520,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('digital-assets', 'digital-assets', false, 52428800,
    array['application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/epub+zip',
          'application/zip']),
  ('seller-documents', 'seller-documents', false, 10485760,
    array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "public reads product media" on storage.objects for select to anon, authenticated
  using (bucket_id in ('product-images', 'product-previews'));

create policy "approved sellers upload product files" on storage.objects for insert to authenticated
  with check (
    bucket_id in ('product-images', 'product-previews', 'digital-assets')
    and (storage.foldername(name))[1] = public.my_seller_id()::text
    and public.is_approved_seller()
  );

create policy "sellers read own paid files" on storage.objects for select to authenticated
  using (bucket_id = 'digital-assets' and (storage.foldername(name))[1] = public.my_seller_id()::text);

create policy "sellers delete own product files" on storage.objects for delete to authenticated
  using (
    bucket_id in ('product-images', 'product-previews', 'digital-assets')
    and (storage.foldername(name))[1] = public.my_seller_id()::text
  );

create policy "applicants upload own documents" on storage.objects for insert to authenticated
  with check (bucket_id = 'seller-documents' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "applicants and admins read documents" on storage.objects for select to authenticated
  using (bucket_id = 'seller-documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
