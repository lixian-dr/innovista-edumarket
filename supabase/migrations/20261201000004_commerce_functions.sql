-- Transactional business functions. All run as the owner (SECURITY DEFINER) and check
-- the caller themselves. Functions marked SERVICE ONLY are executable only by the
-- service_role used in webhooks and cron jobs.

-- ================================================================ commission
create or replace function public.commission_rate_for(p_seller uuid, p_category uuid, p_division public.division)
returns int language plpgsql stable security definer set search_path = '' as $$
declare v int;
begin
  select rate_bps into v from public.commission_rules where scope = 'seller' and scope_key = p_seller::text;
  if v is null then select rate_bps into v from public.commission_rules where scope = 'category' and scope_key = p_category::text; end if;
  if v is null then select rate_bps into v from public.commission_rules where scope = 'division' and scope_key = p_division::text; end if;
  if v is null then select rate_bps into v from public.commission_rules where scope = 'global' and scope_key = '*'; end if;
  if v is null then raise exception 'commission_not_configured'; end if;
  return v;
end $$;

-- ================================================================ checkout
-- Creates one order from the caller's cart: validates every line against live prices
-- and stock, reserves stock, snapshots commission, creates one shipment per physical
-- seller, creates the payment row, and empties the cart. All or nothing.
create or replace function public.create_order(p_msisdn text, p_channel text, p_address_id uuid default null)
returns table (order_id uuid, payment_id uuid, total_tzs bigint)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_cart uuid;
  v_order uuid;
  v_payment uuid;
  v_item uuid;
  v_addr public.addresses%rowtype;
  v_has_physical boolean := false;
  v_subtotal bigint := 0;
  v_delivery bigint := 0;
  v_count int := 0;
  v_rate int;
  v_fee bigint;
  v_price bigint;
  v_provider text;
  r record;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_msisdn is null or p_msisdn !~ '^255[67][0-9]{8}$' then raise exception 'invalid_msisdn'; end if;
  if p_channel is null or p_channel not in ('mpesa', 'mixx', 'airtel', 'halopesa') then raise exception 'invalid_channel'; end if;

  select id into v_cart from public.carts where user_id = v_uid;
  if v_cart is null then raise exception 'cart_empty'; end if;

  -- The server action that called us assigns the configured provider before initiating.
  v_provider := 'unassigned';

  -- Lock the variants in this cart in a fixed order so concurrent checkouts serialise.
  perform 1 from public.product_variants
   where id in (select variant_id from public.cart_items where cart_id = v_cart and variant_id is not null)
   order by id for update;

  for r in
    select ci.quantity, p.id as product_id, p.status, p.division, p.seller_id,
           v.id as variant_id, v.stock_qty, v.reserved_qty
      from public.cart_items ci
      join public.products p on p.id = ci.product_id
      left join public.product_variants v on v.id = ci.variant_id and v.product_id = p.id
     where ci.cart_id = v_cart
  loop
    v_count := v_count + 1;
    if r.status <> 'published' or not public.seller_is_active(r.seller_id) then
      raise exception 'item_unavailable';
    end if;
    if r.division = 'digital' then
      if r.quantity <> 1 then raise exception 'invalid_quantity'; end if;
      if exists (select 1 from public.entitlements e
                  where e.user_id = v_uid and e.product_id = r.product_id and e.revoked_at is null) then
        raise exception 'already_owned';
      end if;
    else
      if r.variant_id is null then raise exception 'variant_required'; end if;
      if r.stock_qty - r.reserved_qty < r.quantity then raise exception 'insufficient_stock'; end if;
      v_has_physical := true;
    end if;
  end loop;
  if v_count = 0 then raise exception 'cart_empty'; end if;

  if v_has_physical then
    select * into v_addr from public.addresses where id = p_address_id and user_id = v_uid;
    if not found then raise exception 'address_required'; end if;
  end if;

  insert into public.orders (buyer_id, status, expires_at, delivery_address)
  values (
    v_uid, 'awaiting_payment',
    now() + make_interval(mins => public.setting_int('order_expiry_minutes', 15)),
    case when v_has_physical then jsonb_build_object(
      'recipient_name', v_addr.recipient_name, 'phone', v_addr.phone, 'region', v_addr.region,
      'district', v_addr.district, 'ward', v_addr.ward, 'street', v_addr.street, 'landmark', v_addr.landmark)
    end)
  returning id into v_order;

  for r in
    select ci.quantity, p.id as product_id, p.seller_id, p.category_id, p.division, p.title, p.price_tzs,
           v.id as variant_id, v.option_label, v.price_tzs as variant_price
      from public.cart_items ci
      join public.products p on p.id = ci.product_id
      left join public.product_variants v on v.id = ci.variant_id and v.product_id = p.id
     where ci.cart_id = v_cart
  loop
    v_rate := public.commission_rate_for(r.seller_id, r.category_id, r.division);
    v_price := coalesce(r.variant_price, r.price_tzs);
    insert into public.order_items (
      order_id, seller_id, product_id, variant_id, title_snapshot, fulfilment_type,
      unit_price_tzs, quantity, line_total_tzs, commission_rate_bps, commission_tzs, seller_net_tzs)
    values (
      v_order, r.seller_id, r.product_id, r.variant_id,
      r.title || case when r.variant_id is not null and r.option_label <> 'Standard' then ' (' || r.option_label || ')' else '' end,
      case when r.division = 'digital' then 'digital'::public.fulfilment_type else 'physical'::public.fulfilment_type end,
      v_price, r.quantity, v_price * r.quantity, v_rate,
      (v_price * r.quantity * v_rate) / 10000,
      v_price * r.quantity - (v_price * r.quantity * v_rate) / 10000)
    returning id into v_item;
    v_subtotal := v_subtotal + v_price * r.quantity;

    if r.variant_id is not null then
      update public.product_variants set reserved_qty = reserved_qty + r.quantity where id = r.variant_id;
    end if;
  end loop;

  for r in
    select distinct oi.seller_id from public.order_items oi
     where oi.order_id = v_order and oi.fulfilment_type = 'physical'
  loop
    select dz.fee_tzs into v_fee from public.delivery_zones dz
     where dz.seller_id = r.seller_id and dz.region in (v_addr.region, 'ALL')
     order by (dz.region = 'ALL') limit 1;
    if v_fee is null then raise exception 'no_delivery_to_region'; end if;
    insert into public.shipments (order_id, seller_id, delivery_fee_tzs) values (v_order, r.seller_id, v_fee);
    v_delivery := v_delivery + v_fee;
  end loop;

  update public.orders
     set subtotal_tzs = v_subtotal, delivery_fee_tzs = v_delivery, total_tzs = v_subtotal + v_delivery
   where id = v_order;

  insert into public.payments (order_id, provider, idempotency_key, msisdn, channel, amount_tzs, status)
  values (v_order, v_provider, gen_random_uuid()::text, p_msisdn, p_channel, v_subtotal + v_delivery, 'initiated')
  returning id into v_payment;

  delete from public.cart_items where cart_id = v_cart;

  return query select v_order, v_payment, v_subtotal + v_delivery;
end $$;

-- ================================================================ internal stock release
create or replace function public.release_reservations(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select variant_id, quantity from public.order_items
            where order_id = p_order and variant_id is not null
            order by variant_id
  loop
    update public.product_variants
       set reserved_qty = greatest(reserved_qty - r.quantity, 0)
     where id = r.variant_id;
  end loop;
end $$;
revoke all on function public.release_reservations(uuid) from public;

-- ================================================================ SERVICE ONLY: payment settlement
-- Called only after the webhook signature was verified AND the provider's status API
-- confirmed success. Idempotent. Any mismatch leaves the order unpaid for admin review.
create or replace function public.settle_payment(p_payment_id uuid, p_provider_reference text, p_amount_tzs bigint, p_currency text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_pay public.payments%rowtype;
  v_order public.orders%rowtype;
  v_hold int := public.setting_int('digital_hold_days', 7);
  v_has_physical boolean;
  v_available timestamptz;
  r record;
begin
  select * into v_pay from public.payments where id = p_payment_id for update;
  if not found then raise exception 'payment_not_found'; end if;
  if v_pay.status = 'succeeded' then return 'already_settled'; end if;
  if v_pay.status = 'under_review' then return 'under_review'; end if;

  select * into v_order from public.orders where id = v_pay.order_id for update;

  if p_amount_tzs is distinct from v_pay.amount_tzs or p_currency is distinct from v_pay.currency then
    update public.payments set status = 'under_review', failure_reason = 'amount_mismatch',
           provider_reference = coalesce(provider_reference, p_provider_reference)
     where id = v_pay.id;
    perform public.audit('payment.amount_mismatch', 'payment', v_pay.id::text,
      jsonb_build_object('expected', v_pay.amount_tzs, 'received', p_amount_tzs, 'currency', p_currency));
    return 'under_review';
  end if;

  if v_pay.provider_reference is not null and v_pay.provider_reference <> p_provider_reference then
    update public.payments set status = 'under_review', failure_reason = 'reference_mismatch' where id = v_pay.id;
    perform public.audit('payment.reference_mismatch', 'payment', v_pay.id::text,
      jsonb_build_object('expected', v_pay.provider_reference, 'received', p_provider_reference));
    return 'under_review';
  end if;

  if v_order.status <> 'awaiting_payment' then
    -- Money arrived after the order expired or failed: stock may be gone. Admin decides.
    update public.payments set status = 'under_review', failure_reason = 'late_payment_order_' || v_order.status,
           verified_at = now(), provider_reference = p_provider_reference
     where id = v_pay.id;
    perform public.audit('payment.late', 'payment', v_pay.id::text, jsonb_build_object('order_status', v_order.status));
    return 'under_review';
  end if;

  update public.payments set status = 'succeeded', verified_at = now(), provider_reference = p_provider_reference
   where id = v_pay.id;

  select exists (select 1 from public.order_items where order_id = v_order.id and fulfilment_type = 'physical')
    into v_has_physical;
  update public.orders
     set status = case when v_has_physical then 'paid'::public.order_status else 'fulfilled'::public.order_status end,
         paid_at = now()
   where id = v_order.id;

  for r in select * from public.order_items where order_id = v_order.id order by variant_id nulls first loop
    if r.fulfilment_type = 'digital' then
      insert into public.entitlements (user_id, product_id, order_item_id)
      values (v_order.buyer_id, r.product_id, r.id)
      on conflict (user_id, product_id)
        do update set order_item_id = excluded.order_item_id, revoked_at = null, granted_at = now();
      v_available := now() + make_interval(days => v_hold);
    else
      update public.product_variants
         set stock_qty = stock_qty - r.quantity, reserved_qty = reserved_qty - r.quantity
       where id = r.variant_id;
      insert into public.inventory_movements (variant_id, delta, reason, order_item_id)
      values (r.variant_id, -r.quantity, 'sale', r.id);
      v_available := null; -- cleared when the shipment is delivered
    end if;

    perform public.bump_product_counters(r.product_id, r.quantity, null, null);

    insert into public.ledger_entries (seller_id, entry_type, amount_tzs, order_item_id, available_at, memo)
    values (r.seller_id, 'sale', r.line_total_tzs, r.id, v_available, r.title_snapshot);
    if r.commission_tzs > 0 then
      insert into public.ledger_entries (seller_id, entry_type, amount_tzs, order_item_id, available_at, memo)
      values (r.seller_id, 'commission', -r.commission_tzs, r.id, v_available,
              'Commission ' || (r.commission_rate_bps / 100.0)::text || '%');
    end if;
  end loop;

  for r in select * from public.shipments where order_id = v_order.id loop
    if r.delivery_fee_tzs > 0 then
      insert into public.ledger_entries (seller_id, entry_type, amount_tzs, shipment_id, available_at, memo)
      values (r.seller_id, 'delivery_fee', r.delivery_fee_tzs, r.id, null, 'Delivery fee');
    end if;
  end loop;

  perform public.audit('payment.settled', 'payment', v_pay.id::text,
    jsonb_build_object('order_id', v_order.id, 'amount', p_amount_tzs));
  return 'settled';
end $$;

-- ================================================================ SERVICE ONLY: payment failure
create or replace function public.fail_payment(p_payment_id uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_pay public.payments%rowtype;
  v_order public.orders%rowtype;
begin
  select * into v_pay from public.payments where id = p_payment_id for update;
  if not found then raise exception 'payment_not_found'; end if;
  if v_pay.status not in ('initiated', 'pending') then return 'ignored'; end if;

  update public.payments set status = 'failed', failure_reason = left(coalesce(p_reason, 'failed'), 200)
   where id = v_pay.id;

  select * into v_order from public.orders where id = v_pay.order_id for update;
  if v_order.status = 'awaiting_payment' then
    update public.orders set status = 'payment_failed' where id = v_order.id;
    perform public.release_reservations(v_order.id);
  end if;
  return 'failed';
end $$;

-- ================================================================ SERVICE ONLY: expiry
create or replace function public.expire_orders() returns int
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n int := 0;
begin
  for r in
    select id from public.orders
     where status = 'awaiting_payment' and expires_at < now()
     order by expires_at
     for update skip locked
  loop
    update public.orders set status = 'expired' where id = r.id;
    update public.payments set status = 'expired' where order_id = r.id and status in ('initiated', 'pending');
    perform public.release_reservations(r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ================================================================ delivery
create or replace function public.release_shipment_earnings(p_shipment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ship public.shipments%rowtype;
  v_at timestamptz := now() + make_interval(days => public.setting_int('physical_hold_days', 3));
begin
  select * into v_ship from public.shipments where id = p_shipment;
  update public.ledger_entries
     set available_at = v_at
   where available_at is null
     and seller_id = v_ship.seller_id
     and (shipment_id = v_ship.id
          or order_item_id in (select id from public.order_items
                                where order_id = v_ship.order_id and seller_id = v_ship.seller_id
                                  and fulfilment_type = 'physical'));
end $$;
revoke all on function public.release_shipment_earnings(uuid) from public;

create or replace function public.complete_order_if_delivered(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.shipments where order_id = p_order and status <> 'delivered') then
    update public.orders set status = 'fulfilled' where id = p_order and status = 'paid';
  end if;
end $$;
revoke all on function public.complete_order_if_delivered(uuid) from public;

create or replace function public.seller_update_shipment(p_shipment uuid, p_status public.shipment_status, p_carrier text default null, p_tracking_ref text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ship public.shipments%rowtype;
  v_order_status public.order_status;
  v_rank_old int;
  v_rank_new int;
begin
  select * into v_ship from public.shipments where id = p_shipment for update;
  if not found or v_ship.seller_id is distinct from public.my_seller_id() then raise exception 'forbidden'; end if;
  select status into v_order_status from public.orders where id = v_ship.order_id;
  if v_order_status not in ('paid', 'partially_refunded') then raise exception 'order_not_paid'; end if;

  v_rank_old := array_position(array['pending', 'packed', 'dispatched', 'delivered']::public.shipment_status[], v_ship.status);
  v_rank_new := array_position(array['pending', 'packed', 'dispatched', 'delivered']::public.shipment_status[], p_status);
  if v_rank_new is null or v_rank_old is null or v_rank_new <= v_rank_old then raise exception 'invalid_transition'; end if;

  update public.shipments
     set status = p_status,
         carrier = coalesce(nullif(trim(p_carrier), ''), carrier),
         tracking_ref = coalesce(nullif(trim(p_tracking_ref), ''), tracking_ref),
         delivered_at = case when p_status = 'delivered' then now() else delivered_at end
   where id = p_shipment;
  insert into public.shipment_events (shipment_id, status, actor_id) values (p_shipment, p_status, auth.uid());

  if p_status = 'delivered' then
    perform public.release_shipment_earnings(p_shipment);
    perform public.complete_order_if_delivered(v_ship.order_id);
  end if;
end $$;

create or replace function public.buyer_confirm_delivery(p_shipment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ship public.shipments%rowtype;
begin
  select * into v_ship from public.shipments where id = p_shipment for update;
  if not found or not public.is_order_buyer(v_ship.order_id) then raise exception 'forbidden'; end if;
  if v_ship.status not in ('packed', 'dispatched') then raise exception 'invalid_transition'; end if;
  update public.shipments set status = 'delivered', delivered_at = now() where id = p_shipment;
  insert into public.shipment_events (shipment_id, status, note, actor_id)
  values (p_shipment, 'delivered', 'Confirmed by buyer', auth.uid());
  perform public.release_shipment_earnings(p_shipment);
  perform public.complete_order_if_delivered(v_ship.order_id);
end $$;

-- ================================================================ refunds
create or replace function public.request_refund(p_order_item uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_item public.order_items%rowtype;
  v_id uuid;
begin
  select oi.* into v_item from public.order_items oi
    join public.orders o on o.id = oi.order_id
   where oi.id = p_order_item and o.buyer_id = auth.uid()
     and o.status in ('paid', 'fulfilled', 'partially_refunded');
  if not found then raise exception 'forbidden'; end if;
  if exists (select 1 from public.refunds where order_item_id = p_order_item and status in ('requested', 'approved', 'processed')) then
    raise exception 'refund_exists';
  end if;
  insert into public.refunds (order_item_id, requested_by, reason, amount_tzs)
  values (p_order_item, auth.uid(), trim(p_reason), v_item.line_total_tzs)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_decide_refund(p_refund uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ref public.refunds%rowtype;
  v_item public.order_items%rowtype;
  v_buyer uuid;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into v_ref from public.refunds where id = p_refund for update;
  if not found or v_ref.status <> 'requested' then raise exception 'invalid_state'; end if;

  if not p_approve then
    update public.refunds set status = 'rejected', decision_note = p_note, decided_by = auth.uid(), decided_at = now() where id = p_refund;
    perform public.audit('refund.rejected', 'refund', p_refund::text, jsonb_build_object('note', p_note));
    return;
  end if;

  select * into v_item from public.order_items where id = v_ref.order_item_id;
  select buyer_id into v_buyer from public.orders where id = v_item.order_id for update;

  update public.refunds set status = 'approved', decision_note = p_note, decided_by = auth.uid(), decided_at = now() where id = p_refund;

  -- Clear this item's earnings now so the reversal nets out immediately.
  update public.ledger_entries set available_at = now()
   where order_item_id = v_item.id and (available_at is null or available_at > now());
  insert into public.ledger_entries (seller_id, entry_type, amount_tzs, order_item_id, refund_id, available_at, memo)
  values (v_item.seller_id, 'refund', -v_item.line_total_tzs, v_item.id, p_refund, now(), 'Refund: ' || v_item.title_snapshot);
  if v_item.commission_tzs > 0 then
    insert into public.ledger_entries (seller_id, entry_type, amount_tzs, order_item_id, refund_id, available_at, memo)
    values (v_item.seller_id, 'commission', v_item.commission_tzs, v_item.id, p_refund, now(), 'Commission returned on refund');
  end if;

  if v_item.fulfilment_type = 'digital' then
    update public.entitlements set revoked_at = now() where order_item_id = v_item.id and revoked_at is null;
  end if;

  update public.orders o
     set status = case
       when not exists (
         select 1 from public.order_items oi
          where oi.order_id = o.id
            and not exists (select 1 from public.refunds rf where rf.order_item_id = oi.id and rf.status in ('approved', 'processed')))
       then 'refunded'::public.order_status
       else 'partially_refunded'::public.order_status end
   where o.id = v_item.order_id;

  perform public.audit('refund.approved', 'refund', p_refund::text, jsonb_build_object('amount', v_ref.amount_tzs, 'note', p_note));
end $$;

-- Records that the money was actually returned (manually or by provider API).
create or replace function public.admin_mark_refund_processed(p_refund uuid, p_reference text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if coalesce(trim(p_reference), '') = '' then raise exception 'reference_required'; end if;
  update public.refunds set status = 'processed', provider_reference = trim(p_reference)
   where id = p_refund and status = 'approved';
  if not found then raise exception 'invalid_state'; end if;
  perform public.audit('refund.processed', 'refund', p_refund::text, jsonb_build_object('reference', p_reference));
end $$;

-- ================================================================ seller balances and payouts
create or replace function public.seller_balances(p_seller uuid default null)
returns table (available_tzs bigint, pending_tzs bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_seller uuid := coalesce(p_seller, public.my_seller_id());
begin
  if v_seller is null or (v_seller is distinct from public.my_seller_id() and not public.is_admin()) then
    raise exception 'forbidden';
  end if;
  return query
    select coalesce(sum(amount_tzs) filter (where available_at is not null and available_at <= now()), 0)::bigint,
           coalesce(sum(amount_tzs) filter (where available_at is null or available_at > now()), 0)::bigint
      from public.ledger_entries where seller_id = v_seller;
end $$;

create or replace function public.seller_request_payout(p_amount_tzs bigint, p_account uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_seller uuid := public.my_seller_id();
  v_available bigint;
  v_id uuid;
begin
  if v_seller is null or not public.is_approved_seller() then raise exception 'forbidden'; end if;
  perform 1 from public.seller_profiles where id = v_seller for update; -- one payout request at a time
  if not exists (select 1 from public.seller_payout_accounts where id = p_account and seller_id = v_seller) then
    raise exception 'invalid_account';
  end if;
  if p_amount_tzs is null or p_amount_tzs <= 0 or p_amount_tzs < public.setting_int('payout_min_tzs', 0) then
    raise exception 'below_minimum';
  end if;
  select coalesce(sum(amount_tzs), 0) into v_available from public.ledger_entries
   where seller_id = v_seller and available_at is not null and available_at <= now();
  if p_amount_tzs > v_available then raise exception 'insufficient_balance'; end if;

  insert into public.payouts (seller_id, payout_account_id, amount_tzs) values (v_seller, p_account, p_amount_tzs)
  returning id into v_id;
  insert into public.ledger_entries (seller_id, entry_type, amount_tzs, payout_id, available_at, memo)
  values (v_seller, 'payout', -p_amount_tzs, v_id, now(), 'Payout request');
  return v_id;
end $$;

create or replace function public.admin_decide_payout(p_payout uuid, p_action text, p_reference text default null, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.payouts%rowtype;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into v from public.payouts where id = p_payout for update;
  if not found then raise exception 'not_found'; end if;

  if p_action = 'approve' and v.status = 'requested' then
    update public.payouts set status = 'approved', note = p_note, decided_by = auth.uid(), decided_at = now() where id = p_payout;
  elsif p_action = 'mark_paid' and v.status = 'approved' then
    if coalesce(trim(p_reference), '') = '' then raise exception 'reference_required'; end if;
    update public.payouts set status = 'paid', provider_reference = trim(p_reference), note = coalesce(p_note, note) where id = p_payout;
  elsif (p_action = 'reject' and v.status = 'requested') or (p_action = 'mark_failed' and v.status = 'approved') then
    update public.payouts
       set status = case when p_action = 'reject' then 'rejected'::public.payout_status else 'failed'::public.payout_status end,
           note = p_note, decided_by = auth.uid(), decided_at = now()
     where id = p_payout;
    insert into public.ledger_entries (seller_id, entry_type, amount_tzs, payout_id, available_at, memo)
    values (v.seller_id, 'adjustment', v.amount_tzs, p_payout, now(), 'Payout returned to balance');
  else
    raise exception 'invalid_transition';
  end if;
  perform public.audit('payout.' || p_action, 'payout', p_payout::text, jsonb_build_object('reference', p_reference, 'note', p_note));
end $$;

-- ================================================================ reviews
create or replace function public.seller_reply_review(p_review uuid, p_reply text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_product uuid;
begin
  select product_id into v_product from public.reviews where id = p_review;
  if v_product is null or not public.owns_product(v_product) then raise exception 'forbidden'; end if;
  update public.reviews set seller_reply = nullif(left(trim(p_reply), 1000), '') where id = p_review;
end $$;

create or replace function public.admin_set_review_status(p_review uuid, p_status public.review_status)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  update public.reviews set status = p_status where id = p_review;
  perform public.audit('review.' || p_status, 'review', p_review::text);
end $$;

-- ================================================================ admin: sellers, products, roles, rules
create or replace function public.admin_set_seller_status(p_seller uuid, p_status public.seller_status, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select user_id into v_user from public.seller_profiles where id = p_seller for update;
  if v_user is null then raise exception 'not_found'; end if;

  update public.seller_profiles
     set status = p_status,
         rejection_reason = case when p_status in ('rejected', 'suspended') then p_reason else null end,
         approved_at = case when p_status = 'approved' then coalesce(approved_at, now()) else approved_at end
   where id = p_seller;

  if p_status = 'approved' then
    insert into public.user_roles (user_id, role, granted_by) values (v_user, 'seller', auth.uid())
    on conflict do nothing;
  else
    delete from public.user_roles where user_id = v_user and role = 'seller';
  end if;
  perform public.audit('seller.' || p_status, 'seller', p_seller::text, jsonb_build_object('reason', p_reason));
end $$;

create or replace function public.admin_set_product_status(p_product uuid, p_status public.product_status, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  update public.products
     set status = p_status,
         rejection_reason = case when p_status = 'rejected' then p_reason else null end
   where id = p_product;
  if not found then raise exception 'not_found'; end if;
  perform public.audit('product.' || p_status, 'product', p_product::text, jsonb_build_object('reason', p_reason));
end $$;

create or replace function public.admin_set_role(p_user uuid, p_role public.app_role, p_grant boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_role = 'seller' then raise exception 'use_seller_approval'; end if;
  if not p_grant and p_role = 'admin' and p_user = auth.uid() then raise exception 'cannot_remove_own_admin'; end if;
  if p_grant then
    insert into public.user_roles (user_id, role, granted_by) values (p_user, p_role, auth.uid()) on conflict do nothing;
  else
    delete from public.user_roles where user_id = p_user and role = p_role;
  end if;
  perform public.audit(case when p_grant then 'role.granted' else 'role.revoked' end, 'user', p_user::text,
    jsonb_build_object('role', p_role));
end $$;

create or replace function public.admin_set_commission(p_scope text, p_scope_key text, p_rate_bps int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  insert into public.commission_rules (scope, scope_key, rate_bps) values (p_scope, p_scope_key, p_rate_bps)
  on conflict (scope, scope_key) do update set rate_bps = excluded.rate_bps, created_at = now();
  perform public.audit('commission.set', 'commission_rule', p_scope || ':' || p_scope_key, jsonb_build_object('rate_bps', p_rate_bps));
end $$;

create or replace function public.admin_delete_commission(p_rule uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  delete from public.commission_rules where id = p_rule;
  perform public.audit('commission.deleted', 'commission_rule', p_rule::text);
end $$;

create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_key not in ('order_expiry_minutes', 'digital_hold_days', 'physical_hold_days', 'payout_min_tzs') then
    raise exception 'unknown_setting';
  end if;
  if jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric < 0 then raise exception 'invalid_value'; end if;
  insert into public.platform_settings (key, value) values (p_key, p_value)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  perform public.audit('setting.set', 'setting', p_key, jsonb_build_object('value', p_value));
end $$;

-- ================================================================ copyright
create or replace function public.admin_resolve_complaint(p_complaint uuid, p_status public.complaint_status, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.copyright_complaints%rowtype;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into v from public.copyright_complaints where id = p_complaint for update;
  if not found then raise exception 'not_found'; end if;

  if p_status in ('under_review', 'upheld') then
    -- hide the product while reviewing, or for good if upheld
    if v.product_status_before is null then
      update public.copyright_complaints
         set product_status_before = (select status from public.products where id = v.product_id)
       where id = p_complaint;
    end if;
    update public.products
       set status = 'rejected',
           rejection_reason = case when p_status = 'upheld'
             then 'Removed after a copyright complaint was upheld.'
             else 'Hidden while a copyright complaint is reviewed.' end
     where id = v.product_id;
  elsif p_status = 'rejected' and v.product_status_before is not null then
    update public.products set status = v.product_status_before, rejection_reason = null where id = v.product_id;
  end if;

  update public.copyright_complaints
     set status = p_status, resolution_note = p_note,
         decided_at = case when p_status in ('upheld', 'rejected') then now() else decided_at end
   where id = p_complaint;
  perform public.audit('copyright.' || p_status, 'copyright_complaint', p_complaint::text, jsonb_build_object('note', p_note));
end $$;

-- ================================================================ execute privileges
-- Postgres grants EXECUTE to PUBLIC by default, and Supabase also grants it to anon and
-- authenticated. Lock every function down, then open only what each role needs.
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.has_role(public.app_role), public.is_admin(), public.my_seller_id(), public.is_approved_seller(),
  public.seller_is_active(uuid), public.owns_product(uuid), public.product_is_public(uuid),
  public.is_order_buyer(uuid), public.is_order_seller(uuid), public.setting_int(text, int)
  to anon, authenticated;

grant execute on function
  public.create_order(text, text, uuid),
  public.seller_update_shipment(uuid, public.shipment_status, text, text),
  public.buyer_confirm_delivery(uuid),
  public.request_refund(uuid, text),
  public.seller_balances(uuid),
  public.seller_request_payout(bigint, uuid),
  public.seller_reply_review(uuid, text),
  public.admin_decide_refund(uuid, boolean, text),
  public.admin_mark_refund_processed(uuid, text),
  public.admin_decide_payout(uuid, text, text, text),
  public.admin_set_review_status(uuid, public.review_status),
  public.admin_set_seller_status(uuid, public.seller_status, text),
  public.admin_set_product_status(uuid, public.product_status, text),
  public.admin_set_role(uuid, public.app_role, boolean),
  public.admin_set_commission(text, text, int),
  public.admin_delete_commission(uuid),
  public.admin_set_setting(text, jsonb),
  public.admin_resolve_complaint(uuid, public.complaint_status, text)
  to authenticated;

-- SERVICE ONLY
grant execute on function
  public.settle_payment(uuid, text, bigint, text),
  public.fail_payment(uuid, text),
  public.expire_orders()
  to service_role;

-- Trigger functions run as the table owner regardless of EXECUTE, but the invoker
-- trigger on products needs EXECUTE for client roles.
grant execute on function public.products_before_write() to authenticated;
grant execute on function public.set_updated_at() to anon, authenticated;
