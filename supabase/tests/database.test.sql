-- Database security and commerce tests. Run with supabase/tests/run.sh
-- Every assertion raises on failure, and psql stops at the first failure.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

-- ---------------------------------------------------------------- test helpers
create schema tests;
grant usage on schema tests to anon, authenticated, service_role;

create function tests.as_user(uid uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false);
  execute 'set role authenticated';
end $$;
create function tests.as_anon() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', false);
  execute 'set role anon';
end $$;
create function tests.as_service() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"service_role"}', false);
  execute 'set role service_role';
end $$;
create function tests.as_owner() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '{}', false);
end $$;
create function tests.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
create function tests.throws(stmt text, pattern text, msg text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlerrm ilike '%' || pattern || '%' then
      raise notice 'ok - % (%)', msg, sqlerrm;
      return;
    end if;
    raise exception 'FAIL: % — expected error like "%", got "%"', msg, pattern, sqlerrm;
  end;
  raise exception 'FAIL: % — expected error like "%", but it succeeded', msg, pattern;
end $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

\set A '00000000-0000-0000-0000-0000000000a1'
\set B '00000000-0000-0000-0000-0000000000b1'
\set S1U '00000000-0000-0000-0000-0000000000c1'
\set S2U '00000000-0000-0000-0000-0000000000c2'
\set ADM '00000000-0000-0000-0000-0000000000d1'
\set SELLER1 '00000000-0000-0000-0000-000000000051'
\set SELLER2 '00000000-0000-0000-0000-000000000052'
\set D1 '00000000-0000-0000-0000-0000000000e1'
\set D2 '00000000-0000-0000-0000-0000000000e2'
\set P1 '00000000-0000-0000-0000-0000000000f1'
\set V1 '00000000-0000-0000-0000-0000000000f2'
\set ADDR '00000000-0000-0000-0000-0000000000aa'
\set ACCT '00000000-0000-0000-0000-0000000000ac'

-- ---------------------------------------------------------------- 1 sign-up
select tests.as_owner();
insert into auth.users (id, email, raw_user_meta_data) values
  (:'A', 'a@example.test', '{"full_name":"Asha Buyer","locale":"en"}'),
  (:'B', 'b@example.test', '{"full_name":"Baraka Buyer"}'),
  (:'S1U', 's1@example.test', '{"full_name":"Saida Seller"}'),
  (:'S2U', 's2@example.test', '{"full_name":"Sefu Seller"}'),
  (:'ADM', 'admin@example.test', '{"full_name":"Admin"}');
insert into public.user_roles (user_id, role) values (:'ADM', 'admin');

select tests.ok((select count(*) from public.profiles) = 5, 'sign-up creates a profile for every user');
select tests.ok((select locale from public.profiles where id = :'A') = 'en' and (select locale from public.profiles where id = :'B') = 'sw',
  'locale comes from sign-up metadata, defaulting to Kiswahili');
select tests.ok((select count(*) from public.user_roles where role = 'buyer') = 5, 'every new user gets the buyer role');

-- ---------------------------------------------------------------- 2 profile isolation and roles
select tests.as_user(:'A');
select tests.ok((select count(*) from public.profiles) = 1, 'a buyer sees only their own profile');
select tests.throws($$insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000a1', 'admin')$$,
  'permission denied', 'a buyer cannot grant themselves a role');
select tests.throws($$select public.admin_set_role('00000000-0000-0000-0000-0000000000a1', 'admin', true)$$,
  'forbidden', 'a buyer cannot call admin functions');
select tests.throws($$update public.profiles set email = 'x@x.test' where id = auth.uid()$$,
  'permission denied', 'a user cannot change the email copy on their profile');
update public.profiles set full_name = 'Asha B' where id = :'A';
select tests.ok((select full_name from public.profiles where id = :'A') = 'Asha B', 'a user can edit their own name');

-- ---------------------------------------------------------------- 3 seller onboarding
select tests.as_user(:'S1U');
select tests.throws($$insert into public.seller_profiles (user_id, seller_type, display_name, slug, phone, region, status)
  values (auth.uid(), 'individual', 'Saida Resources', 'saida-resources', '255712000001', 'Dodoma', 'approved')$$,
  'row-level security', 'an applicant cannot create an already-approved seller profile');
insert into public.seller_profiles (id, user_id, seller_type, display_name, slug, phone, region)
  values (:'SELLER1', :'S1U', 'individual', 'Saida Resources', 'saida-resources', '255712000001', 'Dodoma');
select tests.throws($$update public.seller_profiles set status = 'approved' where user_id = auth.uid()$$,
  'permission denied', 'an applicant cannot approve themselves');
select tests.throws($$insert into public.products (id, seller_id, category_id, division, title, slug, price_tzs)
  values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000051',
          (select id from public.categories where slug = 'schemes-of-work'), 'digital', 'Form Two Biology scheme', 'f2-bio', 5000)$$,
  'row-level security', 'a pending seller cannot create products');

select tests.as_user(:'S2U');
insert into public.seller_profiles (id, user_id, seller_type, display_name, slug, phone, region, business_name, tin)
  values (:'SELLER2', :'S2U', 'business', 'Sefu Supplies', 'sefu-supplies', '255712000002', 'Arusha', 'Sefu Ltd', '123-456-789');

select tests.as_user(:'ADM');
select public.admin_set_seller_status(:'SELLER1', 'approved');
select public.admin_set_seller_status(:'SELLER2', 'approved');
select tests.ok((select count(*) from public.user_roles where role = 'seller') = 2, 'approval grants the seller role');

select tests.as_anon();
select tests.ok((select count(*) from public.seller_storefronts) = 2, 'approved sellers appear in the public storefront view');
select tests.throws($$select tin from public.seller_profiles$$, 'permission denied', 'guests cannot read seller private details');
select tests.throws($$update public.seller_storefronts set display_name = 'Hijacked'$$, 'permission denied', 'guests cannot edit sellers through the storefront view');
select tests.as_user(:'S2U');
select tests.throws($$update public.seller_storefronts set display_name = 'Hijacked'$$, 'permission denied', 'other users cannot edit sellers through the storefront view');

-- ---------------------------------------------------------------- 4 products and moderation
select tests.as_user(:'S1U');
insert into public.products (id, seller_id, category_id, division, title, slug, price_tzs, description)
  values (:'D1', :'SELLER1', (select id from public.categories where slug = 'schemes-of-work'), 'digital',
          'Form Two Biology scheme of work', 'f2-biology-scheme', 5000, 'Week by week scheme of work');
insert into public.products (id, seller_id, category_id, division, title, slug, price_tzs)
  values (:'D2', :'SELLER1', (select id from public.categories where slug = 'examinations'), 'digital',
          'Form Four Chemistry mock exam', 'f4-chem-mock', 3000);
insert into public.products (id, seller_id, category_id, division, title, slug, price_tzs)
  values (:'P1', :'SELLER1', (select id from public.categories where slug = 'science-models'), 'physical_teaching',
          'Plant cell model', 'plant-cell-model', 65000);
select tests.throws($$insert into public.products (seller_id, category_id, division, title, slug, price_tzs)
  values ('00000000-0000-0000-0000-000000000051', (select id from public.categories where slug = 'exercise-books'), 'digital', 'Wrong', 'wrong-cat', 100)$$,
  'category_division_mismatch', 'a product must sit in a category of its own division');
select tests.throws($$update public.products set sales_count = 999 where id = '00000000-0000-0000-0000-0000000000e1'$$,
  'permission denied', 'a seller cannot edit sales or rating counters');

insert into public.digital_assets (product_id, storage_path, file_name, mime_type, size_bytes)
  values (:'D1', :'SELLER1' || '/' || :'D1' || '/v1.pdf', 'scheme.pdf', 'application/pdf', 1000);
insert into public.digital_assets (product_id, storage_path, file_name, mime_type, size_bytes)
  values (:'D2', :'SELLER1' || '/' || :'D2' || '/v1.pdf', 'exam.pdf', 'application/pdf', 1000);
insert into public.digital_assets (product_id, storage_path, file_name, mime_type, size_bytes)
  values (:'D1', :'SELLER1' || '/' || :'D1' || '/v2.pdf', 'scheme-v2.pdf', 'application/pdf', 1200);
select tests.ok((select count(*) from public.digital_assets where product_id = :'D1' and is_current) = 1
  and (select version from public.digital_assets where product_id = :'D1' and is_current) = 2,
  'uploading a new file version retires the old one');
select tests.throws($$insert into public.digital_assets (product_id, storage_path, file_name, mime_type, size_bytes)
  values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000052/x/y.pdf', 'y.pdf', 'application/pdf', 5)$$,
  'row-level security', 'a seller cannot register a file stored in another seller''s folder');

select tests.throws($$update public.products set status = 'published' where id = '00000000-0000-0000-0000-0000000000e1'$$,
  'row-level security', 'a seller cannot publish their own product');
update public.products set status = 'pending_review' where id in (:'D1', :'D2', :'P1');

select tests.as_user(:'S2U');
select tests.ok((select count(*) from public.products) = 0, 'another seller cannot see unpublished products');
update public.products set title = 'Hijacked' where id = :'D1';
select tests.as_owner();
select tests.ok((select title from public.products where id = :'D1') <> 'Hijacked', 'another seller cannot edit my product');

select tests.as_user(:'ADM');
select tests.throws($$select public.admin_set_product_status('00000000-0000-0000-0000-0000000000f1', 'published')$$,
  'publish_requires_variant', 'a physical product needs stock before it can be published');
select tests.as_user(:'S1U');
insert into public.product_variants (id, product_id, stock_qty) values (:'V1', :'P1', 1);
insert into public.delivery_zones (seller_id, region, fee_tzs) values (:'SELLER1', 'ALL', 6000);
select tests.as_user(:'ADM');
select public.admin_set_product_status(:'D1', 'published');
select public.admin_set_product_status(:'D2', 'published');
select public.admin_set_product_status(:'P1', 'published');

select tests.as_anon();
select tests.ok((select count(*) from public.products) = 3, 'guests see published products');
select tests.throws($$select * from public.digital_assets$$, 'permission denied', 'guests cannot read paid file records');
select tests.as_user(:'A');
select tests.ok((select count(*) from public.digital_assets) = 0, 'buyers cannot read paid file records');

select tests.as_user(:'S1U');
select tests.throws($$update public.products set title = 'Form Two Biology scheme of work (2027)', status = 'published' where id = '00000000-0000-0000-0000-0000000000e1'$$,
  'row-level security', 'a seller cannot keep a product published while editing it');

-- ---------------------------------------------------------------- 5 checkout
select tests.as_user(:'A');
insert into public.carts (user_id) values (:'A');
insert into public.cart_items (cart_id, product_id, quantity) select id, :'D1', 1 from public.carts;
insert into public.cart_items (cart_id, product_id, variant_id, quantity) select id, :'P1', :'V1', 1 from public.carts;
select tests.throws($$select * from public.create_order('0712345678', 'mpesa', null)$$, 'invalid_msisdn', 'checkout requires an international mobile number');
select tests.throws($$select * from public.create_order('255712345678', 'mpesa', null)$$, 'address_required', 'physical items need a delivery address');
insert into public.addresses (id, user_id, recipient_name, phone, region, district)
  values (:'ADDR', :'A', 'Asha', '255712345678', 'Dodoma', 'Dodoma Urban');
select tests.throws(format($$select * from public.create_order('255712345678', 'mpesa', %L)$$, :'ADDR'),
  'commission_not_configured', 'checkout refuses to run until an admin sets the commission');
select tests.ok((select count(*) from public.cart_items) = 2, 'a failed checkout leaves the cart untouched');

select tests.as_user(:'ADM');
select public.admin_set_commission('global', '*', 1000);

select tests.as_user(:'A');
update public.products set price_tzs = 1 where id = :'D1';
select order_id as o1, payment_id as pay1, total_tzs as t1 from public.create_order('255712345678', 'mpesa', :'ADDR') \gset
select tests.ok(:t1 = 5000 + 65000 + 6000, 'order total is database prices plus delivery, whatever the client sent');
select tests.ok((select count(*) from public.cart_items) = 0, 'checkout empties the cart');
select tests.throws($$update public.orders set status = 'paid'$$, 'permission denied', 'a buyer cannot mark their order paid');
select tests.throws($$update public.payments set status = 'succeeded'$$, 'permission denied', 'a buyer cannot mark a payment succeeded');
select tests.throws($$select public.settle_payment((select id from public.payments limit 1), 'X', 1, 'TZS')$$,
  'permission denied', 'a buyer cannot call the settlement function');

select tests.as_owner();
select tests.ok((select reserved_qty from public.product_variants where id = :'V1') = 1, 'checkout reserves stock');
select tests.ok((select commission_tzs from public.order_items where order_id = :'o1' and product_id = :'P1') = 6500,
  'commission is snapshotted on the order line');

select tests.as_user(:'B');
select tests.ok((select count(*) from public.orders) = 0, 'a buyer cannot see another buyer''s orders');
insert into public.carts (user_id) values (:'B');
insert into public.addresses (user_id, recipient_name, phone, region, district) values (:'B', 'Baraka', '255652000000', 'Arusha', 'Arusha');
insert into public.cart_items (cart_id, product_id, variant_id, quantity) select id, :'P1', :'V1', 1 from public.carts;
select tests.throws($$select * from public.create_order('255652000000', 'airtel', (select id from public.addresses limit 1))$$,
  'insufficient_stock', 'the last unit cannot be sold twice while it is reserved');
delete from public.cart_items;

select tests.as_user(:'S1U');
select tests.ok((select count(*) from public.orders where id = :'o1') = 1, 'a seller sees orders containing their items');
select tests.ok((select delivery_address ->> 'region' from public.orders where id = :'o1') = 'Dodoma', 'the seller sees the delivery address');
select tests.ok((select count(*) from public.payments) = 0, 'a seller cannot see buyer payment details');

-- ---------------------------------------------------------------- 6 settlement
select tests.as_service();
update public.payments set provider = 'sandbox', provider_reference = 'SBX-1', status = 'pending' where id = :'pay1';
select tests.ok(public.settle_payment(:'pay1', 'SBX-1', 76000, 'TZS') = 'settled', 'a verified payment settles the order');
select tests.ok(public.settle_payment(:'pay1', 'SBX-1', 76000, 'TZS') = 'already_settled', 'settlement is idempotent');

select tests.as_owner();
select tests.ok((select status from public.orders where id = :'o1') = 'paid', 'the order is paid');
select tests.ok((select stock_qty || '/' || reserved_qty from public.product_variants where id = :'V1') = '0/0', 'payment commits the reserved stock');
select tests.ok((select sum(amount_tzs) from public.ledger_entries where seller_id = :'SELLER1') = 5000 - 500 + 65000 - 6500 + 6000,
  'the ledger holds sales minus commission plus delivery');
select tests.ok((select count(*) from public.ledger_entries where seller_id = :'SELLER1' and available_at is null) = 3,
  'physical earnings stay uncleared until delivery');
select tests.ok((select sales_count from public.products where id = :'D1') = 1, 'sales counters are updated by the system');

select tests.as_user(:'A');
select tests.ok((select count(*) from public.entitlements where product_id = :'D1') = 1, 'the buyer is granted the download');
select tests.as_user(:'B');
select tests.ok((select count(*) from public.entitlements) = 0, 'other buyers have no download rights');

-- wrong amount
insert into public.cart_items (cart_id, product_id, quantity) select id, :'D2', 1 from public.carts;
select order_id as o2, payment_id as pay2 from public.create_order('255652000000', 'airtel', null) \gset
select tests.as_service();
update public.payments set provider = 'sandbox', provider_reference = 'SBX-2', status = 'pending' where id = :'pay2';
select tests.ok(public.settle_payment(:'pay2', 'SBX-2', 300, 'TZS') = 'under_review', 'a wrong amount is flagged for review');
select tests.ok(public.settle_payment(:'pay2', 'SBX-2', 3000, 'TZS') = 'under_review', 'a flagged payment cannot be settled automatically afterwards');
select tests.as_owner();
select tests.ok((select status from public.orders where id = :'o2') = 'awaiting_payment', 'a mismatched payment leaves the order unpaid');
select tests.ok((select count(*) from public.entitlements where user_id = :'B') = 0, 'a mismatched payment grants nothing');

-- ---------------------------------------------------------------- 7 reviews
select tests.as_user(:'B');
select tests.throws($$insert into public.reviews (product_id, user_id, order_item_id, rating) values
  ('00000000-0000-0000-0000-0000000000e1', auth.uid(), (select id from public.order_items limit 1), 5)$$,
  'row-level security', 'a non-buyer cannot review');
select tests.as_user(:'A');
insert into public.reviews (product_id, user_id, order_item_id, rating, body)
  select :'D1', :'A', id, 4, 'Very useful' from public.order_items where order_id = :'o1' and product_id = :'D1';
select tests.ok((select rating_avg from public.products where id = :'D1') = 4, 'reviews update the product rating');
select tests.ok((select reviewer_name from public.reviews limit 1) = 'Asha', 'reviews show only the first name');
select tests.throws($$insert into public.reviews (product_id, user_id, order_item_id, rating) select '00000000-0000-0000-0000-0000000000e1', auth.uid(), id, 1 from public.order_items where product_id = '00000000-0000-0000-0000-0000000000e1'$$,
  'duplicate key', 'one review per purchased item');

insert into public.cart_items (cart_id, product_id, quantity) select id, :'D1', 1 from public.carts;
select tests.throws($$select * from public.create_order('255712345678', 'mpesa', null)$$, 'already_owned', 'a buyer cannot pay twice for a file they own');
delete from public.cart_items;

-- ---------------------------------------------------------------- 8 expiry and late payment
select tests.as_user(:'S1U');
update public.product_variants set stock_qty = 3 where id = :'V1';
select tests.ok((select count(*) from public.inventory_movements where reason = 'restock') = 1, 'restocking is logged');
select tests.as_user(:'B');
insert into public.cart_items (cart_id, product_id, variant_id, quantity) select id, :'P1', :'V1', 2 from public.carts;
select order_id as o3, payment_id as pay3 from public.create_order('255652000000', 'airtel', (select id from public.addresses limit 1)) \gset
select tests.as_owner();
select tests.ok((select reserved_qty from public.product_variants where id = :'V1') = 2, 'second order reserves two units');
update public.orders set expires_at = now() - interval '1 minute' where id = :'o3';
select tests.as_service();
select tests.ok(public.expire_orders() >= 1, 'expired orders are closed');
select tests.as_owner();
select tests.ok((select reserved_qty from public.product_variants where id = :'V1') = 0, 'expiry releases the reservation');
select tests.as_service();
update public.payments set provider_reference = 'SBX-3' where id = :'pay3';
select tests.ok(public.settle_payment(:'pay3', 'SBX-3', 136000, 'TZS') = 'under_review', 'money arriving after expiry is flagged, not settled');

-- ---------------------------------------------------------------- 9 shipping
select tests.as_user(:'S2U');
select tests.throws(format($$select public.seller_update_shipment((select id from public.shipments where order_id = %L), 'packed')$$, :'o1'),
  'forbidden', 'another seller cannot update my shipment');
select tests.as_user(:'S1U');
select public.seller_update_shipment((select id from public.shipments where order_id = :'o1'), 'packed');
select public.seller_update_shipment((select id from public.shipments where order_id = :'o1'), 'dispatched', 'Bus parcel', 'TRK-1');
select tests.throws(format($$select public.seller_update_shipment((select id from public.shipments where order_id = %L), 'pending')$$, :'o1'),
  'invalid_transition', 'shipment status only moves forward');
select tests.as_user(:'A');
select public.buyer_confirm_delivery((select id from public.shipments where order_id = :'o1'));
select tests.ok((select status from public.orders where id = :'o1') = 'fulfilled', 'delivery completes the order');
select tests.as_owner();
select tests.ok((select count(*) from public.ledger_entries where seller_id = :'SELLER1' and available_at is null) = 0,
  'delivery starts the clearing clock for physical earnings');

-- ---------------------------------------------------------------- 10 payouts
select tests.as_user(:'S1U');
insert into public.seller_payout_accounts (id, seller_id, method, provider, account_name, account_number)
  values (:'ACCT', :'SELLER1', 'mobile_money', 'M-Pesa', 'Saida', '255712000001');
select tests.ok((select available_tzs from public.seller_balances()) = 0, 'nothing is available during the holding period');
select tests.throws(format($$select public.seller_request_payout(20000, %L)$$, :'ACCT'), 'insufficient_balance', 'cannot withdraw uncleared earnings');
select tests.as_owner();
update public.ledger_entries set available_at = now() - interval '1 day' where seller_id = :'SELLER1';
select tests.as_user(:'S1U');
select tests.ok((select available_tzs from public.seller_balances()) = 69000, 'cleared earnings become available');
select tests.throws(format($$select public.seller_request_payout(70000, %L)$$, :'ACCT'), 'insufficient_balance', 'cannot withdraw more than the balance');
select tests.throws(format($$select public.seller_request_payout(5000, %L)$$, :'ACCT'), 'below_minimum', 'payouts respect the minimum');
select public.seller_request_payout(20000, :'ACCT') as payout1 \gset
select tests.ok((select available_tzs from public.seller_balances()) = 49000, 'a payout request reserves the amount');
select tests.as_user(:'S2U');
select tests.throws($$select * from public.seller_balances('00000000-0000-0000-0000-000000000051')$$, 'forbidden', 'a seller cannot read another seller''s balance');
select tests.as_user(:'ADM');
select public.admin_decide_payout(:'payout1', 'reject', null, 'Test');
select tests.as_user(:'S1U');
select tests.ok((select available_tzs from public.seller_balances()) = 69000, 'a rejected payout returns to the balance');

-- ---------------------------------------------------------------- 11 refunds
select tests.as_user(:'B');
select tests.throws(format($$select public.request_refund((select id from public.order_items where order_id = %L and product_id = %L), 'Not as described')$$, :'o1', :'D1'),
  'forbidden', 'a buyer cannot request a refund on someone else''s order');
select tests.as_user(:'A');
select public.request_refund((select id from public.order_items where order_id = :'o1' and product_id = :'D1'), 'The file does not open') as refund1 \gset
select tests.throws(format($$select public.request_refund((select id from public.order_items where order_id = %L and product_id = %L), 'Again please')$$, :'o1', :'D1'),
  'refund_exists', 'one open refund per item');
select tests.as_user(:'ADM');
select public.admin_decide_refund(:'refund1', true, 'Approved in test');
select tests.as_owner();
select tests.ok((select revoked_at is not null from public.entitlements where user_id = :'A' and product_id = :'D1'), 'an approved refund revokes the download');
select tests.ok((select sum(amount_tzs) from public.ledger_entries where order_item_id = (select id from public.order_items where order_id = :'o1' and product_id = :'D1')) = 0,
  'an approved refund nets the item to zero in the seller ledger');
select tests.ok((select status from public.orders where id = :'o1') = 'partially_refunded', 'the order shows a partial refund');

-- ---------------------------------------------------------------- 12 storage
select tests.as_user(:'S1U');
select tests.throws(format($$insert into storage.objects (bucket_id, name) values ('digital-assets', %L)$$, :'SELLER2' || '/x/file.pdf'),
  'row-level security', 'a seller cannot upload into another seller''s folder');
insert into storage.objects (bucket_id, name) values ('digital-assets', :'SELLER1' || '/' || :'D1' || '/v3.pdf');
select tests.as_user(:'A');
select tests.ok((select count(*) from storage.objects where bucket_id = 'digital-assets') = 0, 'buyers cannot list or read paid files in storage');
select tests.throws($$insert into storage.objects (bucket_id, name) values ('product-images', 'anything/x.png')$$,
  'row-level security', 'buyers cannot upload product files');

-- ---------------------------------------------------------------- 13 copyright and suspension
select tests.as_anon();
insert into public.copyright_complaints (product_id, complainant_name, complainant_email, claim_details)
  values (:'D2', 'Publisher Ltd', 'legal@publisher.test', 'This exam copies our 2025 paper word for word.');
select tests.throws($$select * from public.copyright_complaints$$, 'permission denied', 'guests cannot read complaints');
select tests.as_user(:'A');
select tests.ok((select count(*) from public.copyright_complaints) = 0, 'buyers cannot read complaints');
select tests.as_user(:'ADM');
select public.admin_resolve_complaint((select id from public.copyright_complaints limit 1), 'under_review', null);
select tests.as_anon();
select tests.ok((select count(*) from public.products where id = :'D2') = 0, 'a product under copyright review is hidden');
select tests.as_user(:'ADM');
select public.admin_resolve_complaint((select id from public.copyright_complaints limit 1), 'rejected', 'Original work');
select tests.as_anon();
select tests.ok((select count(*) from public.products where id = :'D2') = 1, 'a rejected complaint restores the product');

select tests.as_user(:'ADM');
select public.admin_set_seller_status(:'SELLER1', 'suspended', 'Test');
select tests.as_anon();
select tests.ok((select count(*) from public.products) = 0, 'a suspended seller''s products disappear from the catalog');
select tests.as_user(:'ADM');
select public.admin_set_seller_status(:'SELLER1', 'approved');

-- ---------------------------------------------------------------- 14 audit
select tests.as_user(:'A');
select tests.ok((select count(*) from public.audit_logs) = 0, 'buyers cannot read the audit log');
select tests.as_user(:'ADM');
select tests.ok((select count(*) from public.audit_logs) > 10, 'admin and money actions are audited');
select tests.throws($$select public.admin_set_role(auth.uid(), 'admin', false)$$, 'cannot_remove_own_admin', 'an admin cannot remove their own admin role');

select tests.as_owner();
\echo ALL DATABASE TESTS PASSED
