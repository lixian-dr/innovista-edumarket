-- Row-level security and table privileges.
-- Rule: clients get only the privileges listed here. Every write to orders, payments,
-- entitlements, stock reservations, shipments, ledger and payouts goes through a
-- SECURITY DEFINER function in the next migration.

-- Start from nothing for client roles.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- ---------------------------------------------------------------- enable RLS everywhere
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- privileges
-- Public catalog (guests and signed-in users)
grant select on public.categories, public.education_levels, public.subjects,
  public.products, public.product_images, public.product_previews, public.product_variants,
  public.reviews, public.delivery_zones
  to anon, authenticated;
grant insert on public.copyright_complaints to anon, authenticated;

-- Signed-in users
grant select on public.profiles, public.user_roles, public.seller_profiles, public.seller_documents,
  public.seller_payout_accounts, public.addresses, public.digital_assets, public.inventory_movements,
  public.carts, public.cart_items, public.wishlist_items, public.orders, public.order_items,
  public.payments, public.entitlements, public.shipments, public.shipment_events,
  public.commission_rules, public.payouts, public.refunds, public.ledger_entries,
  public.copyright_complaints, public.audit_logs, public.platform_settings, public.download_logs
  to authenticated;

grant update (full_name, phone, locale) on public.profiles to authenticated;

grant insert on public.seller_profiles to authenticated;
grant update (display_name, bio, phone, region, business_name, tin, divisions) on public.seller_profiles to authenticated;
grant insert, delete on public.seller_documents to authenticated;
grant insert, update, delete on public.seller_payout_accounts to authenticated;
grant insert, update, delete on public.addresses to authenticated;

grant insert, update, delete on public.categories, public.education_levels, public.subjects to authenticated;

grant insert, delete on public.products to authenticated;
grant update (category_id, title, description, price_tzs, status, language, education_level_id, subject_id, resource_type)
  on public.products to authenticated;
grant insert, delete on public.product_images, public.product_previews, public.digital_assets to authenticated;
grant insert, delete on public.product_variants to authenticated;
grant update (sku, option_label, price_tzs, stock_qty, low_stock_threshold) on public.product_variants to authenticated;
grant insert, update, delete on public.delivery_zones to authenticated;

grant insert, update, delete on public.carts, public.cart_items to authenticated;
grant insert, delete on public.wishlist_items to authenticated;
grant insert on public.reviews to authenticated;
grant update (rating, body) on public.reviews to authenticated;

-- ---------------------------------------------------------------- profiles and roles
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------- sellers
create policy seller_profiles_select on public.seller_profiles for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy seller_profiles_insert on public.seller_profiles for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and approved_at is null);
create policy seller_profiles_update on public.seller_profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Public storefront fields of approved sellers only (no phone, TIN or status history).
-- The view runs as its owner, so it must be READ ONLY for clients: a simple view is
-- auto-updatable, and an UPDATE through it would bypass seller_profiles RLS.
create view public.seller_storefronts with (security_barrier) as
  select id, display_name, slug, seller_type, region, bio, divisions, created_at
  from public.seller_profiles
  where status = 'approved';
revoke all on public.seller_storefronts from public, anon, authenticated;
grant select on public.seller_storefronts to anon, authenticated;

create policy seller_documents_select on public.seller_documents for select to authenticated
  using (seller_id = public.my_seller_id() or public.is_admin());
create policy seller_documents_insert on public.seller_documents for insert to authenticated
  with check (seller_id = public.my_seller_id() and storage_path like auth.uid()::text || '/%');
create policy seller_documents_delete on public.seller_documents for delete to authenticated
  using (seller_id = public.my_seller_id());

create policy payout_accounts_select on public.seller_payout_accounts for select to authenticated
  using (seller_id = public.my_seller_id() or public.is_admin());
create policy payout_accounts_insert on public.seller_payout_accounts for insert to authenticated
  with check (seller_id = public.my_seller_id());
create policy payout_accounts_update on public.seller_payout_accounts for update to authenticated
  using (seller_id = public.my_seller_id()) with check (seller_id = public.my_seller_id());
create policy payout_accounts_delete on public.seller_payout_accounts for delete to authenticated
  using (seller_id = public.my_seller_id());

create policy addresses_all on public.addresses for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------- catalog
create policy categories_read on public.categories for select to anon, authenticated using (true);
create policy categories_admin_insert on public.categories for insert to authenticated with check (public.is_admin());
create policy categories_admin_update on public.categories for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy categories_admin_delete on public.categories for delete to authenticated using (public.is_admin());

create policy levels_read on public.education_levels for select to anon, authenticated using (true);
create policy levels_admin_insert on public.education_levels for insert to authenticated with check (public.is_admin());
create policy levels_admin_update on public.education_levels for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy levels_admin_delete on public.education_levels for delete to authenticated using (public.is_admin());

create policy subjects_read on public.subjects for select to anon, authenticated using (true);
create policy subjects_admin_insert on public.subjects for insert to authenticated with check (public.is_admin());
create policy subjects_admin_update on public.subjects for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy subjects_admin_delete on public.subjects for delete to authenticated using (public.is_admin());

create policy products_public_read on public.products for select to anon, authenticated
  using (status = 'published' and public.seller_is_active(seller_id));
create policy products_owner_read on public.products for select to authenticated
  using (seller_id = public.my_seller_id() or public.is_admin());
create policy products_insert on public.products for insert to authenticated
  with check (
    seller_id = public.my_seller_id() and public.is_approved_seller()
    and status in ('draft', 'pending_review')
  );
-- Sellers can never set 'published' or 'rejected'; only admin functions can.
-- Editing a published product therefore sends it back to review.
create policy products_update on public.products for update to authenticated
  using (seller_id = public.my_seller_id())
  with check (seller_id = public.my_seller_id() and status in ('draft', 'pending_review', 'archived'));
create policy products_delete on public.products for delete to authenticated
  using (seller_id = public.my_seller_id() and status in ('draft', 'rejected'));

create policy product_images_read on public.product_images for select to anon, authenticated
  using (public.product_is_public(product_id) or public.owns_product(product_id) or public.is_admin());
create policy product_images_insert on public.product_images for insert to authenticated
  with check (public.owns_product(product_id) and storage_path like public.my_seller_id()::text || '/%');
create policy product_images_delete on public.product_images for delete to authenticated
  using (public.owns_product(product_id));

create policy product_previews_read on public.product_previews for select to anon, authenticated
  using (public.product_is_public(product_id) or public.owns_product(product_id) or public.is_admin());
create policy product_previews_insert on public.product_previews for insert to authenticated
  with check (public.owns_product(product_id) and storage_path like public.my_seller_id()::text || '/%');
create policy product_previews_delete on public.product_previews for delete to authenticated
  using (public.owns_product(product_id));

-- Paid files: never readable by buyers. Downloads go through /api/downloads.
create policy digital_assets_owner_read on public.digital_assets for select to authenticated
  using (public.owns_product(product_id) or public.is_admin());
create policy digital_assets_insert on public.digital_assets for insert to authenticated
  with check (public.owns_product(product_id) and storage_path like public.my_seller_id()::text || '/%');
create policy digital_assets_delete on public.digital_assets for delete to authenticated
  using (public.owns_product(product_id) and not is_current);

create policy variants_read on public.product_variants for select to anon, authenticated
  using (public.product_is_public(product_id) or public.owns_product(product_id) or public.is_admin());
create policy variants_insert on public.product_variants for insert to authenticated
  with check (public.owns_product(product_id) and reserved_qty = 0);
create policy variants_update on public.product_variants for update to authenticated
  using (public.owns_product(product_id)) with check (public.owns_product(product_id));
create policy variants_delete on public.product_variants for delete to authenticated
  using (public.owns_product(product_id) and reserved_qty = 0);

create policy inventory_read on public.inventory_movements for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.product_variants v where v.id = variant_id and public.owns_product(v.product_id)));

create policy delivery_zones_read on public.delivery_zones for select to anon, authenticated using (true);
create policy delivery_zones_insert on public.delivery_zones for insert to authenticated
  with check (seller_id = public.my_seller_id());
create policy delivery_zones_update on public.delivery_zones for update to authenticated
  using (seller_id = public.my_seller_id()) with check (seller_id = public.my_seller_id());
create policy delivery_zones_delete on public.delivery_zones for delete to authenticated
  using (seller_id = public.my_seller_id());

-- ---------------------------------------------------------------- shopping
create policy carts_all on public.carts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy cart_items_read on public.cart_items for select to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid()));
create policy cart_items_insert on public.cart_items for insert to authenticated
  with check (
    exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid())
    and public.product_is_public(product_id)
  );
create policy cart_items_update on public.cart_items for update to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid()))
  with check (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid()));
create policy cart_items_delete on public.cart_items for delete to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid()));

create policy wishlist_read on public.wishlist_items for select to authenticated using (user_id = auth.uid());
create policy wishlist_insert on public.wishlist_items for insert to authenticated
  with check (user_id = auth.uid() and public.product_is_public(product_id));
create policy wishlist_delete on public.wishlist_items for delete to authenticated using (user_id = auth.uid());

create policy reviews_read on public.reviews for select to anon, authenticated
  using (status = 'visible' or user_id = auth.uid() or public.is_admin() or public.owns_product(product_id));
create policy reviews_insert on public.reviews for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.id = order_item_id
        and oi.product_id = reviews.product_id
        and o.buyer_id = auth.uid()
        and o.status in ('paid', 'fulfilled', 'partially_refunded')
    )
  );
create policy reviews_update on public.reviews for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------- orders (read only for clients)
create policy orders_read on public.orders for select to authenticated
  using (buyer_id = auth.uid() or public.is_order_seller(id) or public.is_admin());
create policy order_items_read on public.order_items for select to authenticated
  using (public.is_order_buyer(order_id) or seller_id = public.my_seller_id() or public.is_admin());
create policy payments_read on public.payments for select to authenticated
  using (public.is_order_buyer(order_id) or public.is_admin());
create policy entitlements_read on public.entitlements for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy download_logs_read on public.download_logs for select to authenticated
  using (public.is_admin());
create policy shipments_read on public.shipments for select to authenticated
  using (public.is_order_buyer(order_id) or seller_id = public.my_seller_id() or public.is_admin());
create policy shipment_events_read on public.shipment_events for select to authenticated
  using (exists (select 1 from public.shipments s where s.id = shipment_id));

-- ---------------------------------------------------------------- money (read only for clients)
create policy commission_rules_read on public.commission_rules for select to authenticated using (true);
create policy ledger_read on public.ledger_entries for select to authenticated
  using (seller_id = public.my_seller_id() or public.is_admin());
create policy payouts_read on public.payouts for select to authenticated
  using (seller_id = public.my_seller_id() or public.is_admin());
create policy refunds_read on public.refunds for select to authenticated
  using (
    requested_by = auth.uid() or public.is_admin()
    or exists (select 1 from public.order_items oi where oi.id = order_item_id and oi.seller_id = public.my_seller_id())
  );

-- ---------------------------------------------------------------- trust and admin
create policy complaints_insert on public.copyright_complaints for insert to anon, authenticated
  with check (status = 'received' and resolution_note is null and decided_at is null and product_status_before is null);
create policy complaints_read on public.copyright_complaints for select to authenticated
  using (public.is_admin());
create policy audit_read on public.audit_logs for select to authenticated using (public.is_admin());
create policy settings_read on public.platform_settings for select to authenticated using (true);

-- Tables with RLS on and no client policy at all: payment_events, sandbox_payments.
