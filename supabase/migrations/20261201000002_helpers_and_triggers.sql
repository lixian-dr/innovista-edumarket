-- Helper functions used by row-level security, and integrity triggers.
-- Every SECURITY DEFINER function pins search_path to '' and fully qualifies names.

-- ---------------------------------------------------------------- caller helpers
create or replace function public.has_role(r public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = r);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role('admin');
$$;

create or replace function public.my_seller_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.seller_profiles where user_id = auth.uid();
$$;

create or replace function public.is_approved_seller() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.seller_profiles where user_id = auth.uid() and status = 'approved');
$$;

create or replace function public.seller_is_active(p_seller uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.seller_profiles where id = p_seller and status = 'approved');
$$;

create or replace function public.owns_product(p_product uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.products p
    join public.seller_profiles s on s.id = p.seller_id
    where p.id = p_product and s.user_id = auth.uid()
  );
$$;

create or replace function public.product_is_public(p_product uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.products p
    join public.seller_profiles s on s.id = p.seller_id
    where p.id = p_product and p.status = 'published' and s.status = 'approved'
  );
$$;

create or replace function public.is_order_buyer(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.orders where id = p_order and buyer_id = auth.uid());
$$;

create or replace function public.is_order_seller(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.order_items oi
    join public.seller_profiles s on s.id = oi.seller_id
    where oi.order_id = p_order and s.user_id = auth.uid()
  );
$$;

create or replace function public.setting_int(p_key text, p_default int) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::int from public.platform_settings where key = p_key), p_default);
$$;

-- Internal: append to the audit log. Not callable by clients.
create or replace function public.audit(p_action text, p_entity_type text, p_entity_id text, p_details jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_details, '{}'));
$$;
revoke all on function public.audit(text, text, text, jsonb) from public;

-- ---------------------------------------------------------------- new users
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, locale)
  values (
    new.id,
    new.email,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''),
    case when new.raw_user_meta_data ->> 'locale' in ('sw', 'en') then new.raw_user_meta_data ->> 'locale' else 'sw' end
  );
  insert into public.user_roles (user_id, role) values (new.id, 'buyer');
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end $$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- ---------------------------------------------------------------- products
-- SECURITY INVOKER on purpose: current_user must show who is writing.
create or replace function public.products_before_write() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  v_cat_division public.division;
begin
  select division into v_cat_division from public.categories where id = new.category_id;
  if v_cat_division is distinct from new.division then
    raise exception 'category_division_mismatch';
  end if;

  if tg_op = 'UPDATE' then
    new.seller_id := old.seller_id;
    new.division := old.division;
    -- Counters are maintained by system functions only. Inside a SECURITY DEFINER
    -- function current_user is the owner, so only direct client writes are reset.
    if current_user in ('anon', 'authenticated') then
      new.rating_avg := old.rating_avg;
      new.rating_count := old.rating_count;
      new.sales_count := old.sales_count;
    end if;
  end if;

  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    if new.division = 'digital' then
      if not exists (select 1 from public.digital_assets where product_id = new.id and is_current) then
        raise exception 'publish_requires_file';
      end if;
    elsif not exists (select 1 from public.product_variants where product_id = new.id) then
      raise exception 'publish_requires_variant';
    end if;
    new.published_at := coalesce(new.published_at, now());
    new.rejection_reason := null;
  end if;
  return new;
end $$;

create trigger products_before_write
  before insert or update on public.products
  for each row execute function public.products_before_write();

-- System code updates the counters through this function (runs as the owner).
create or replace function public.bump_product_counters(p_product uuid, p_sales int, p_rating_avg numeric, p_rating_count int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.products
     set sales_count = sales_count + coalesce(p_sales, 0),
         rating_avg = coalesce(p_rating_avg, rating_avg),
         rating_count = coalesce(p_rating_count, rating_count)
   where id = p_product;
end $$;
revoke all on function public.bump_product_counters(uuid, int, numeric, int) from public;

-- New digital file version: number it and retire the previous current file.
create or replace function public.digital_assets_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.version := coalesce((select max(version) from public.digital_assets where product_id = new.product_id), 0) + 1;
  new.is_current := true;
  update public.digital_assets set is_current = false where product_id = new.product_id and is_current;
  return new;
end $$;

create trigger digital_assets_before_insert
  before insert on public.digital_assets
  for each row execute function public.digital_assets_before_insert();

-- Seller stock edits are logged; system sales are logged by settle_payment.
create or replace function public.variants_log_stock_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and new.stock_qty <> old.stock_qty then
    insert into public.inventory_movements (variant_id, delta, reason, actor_id)
    values (new.id, new.stock_qty - old.stock_qty,
            case when new.stock_qty > old.stock_qty then 'restock' else 'adjustment' end,
            auth.uid());
  end if;
  return new;
end $$;

create trigger variants_log_stock_change
  after update of stock_qty on public.product_variants
  for each row execute function public.variants_log_stock_change();

-- ---------------------------------------------------------------- reviews
create or replace function public.reviews_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.reviewer_name := coalesce(nullif(split_part((select full_name from public.profiles where id = new.user_id), ' ', 1), ''), 'Buyer');
  new.status := 'visible';
  new.seller_reply := null;
  return new;
end $$;

create trigger reviews_before_insert
  before insert on public.reviews
  for each row execute function public.reviews_before_insert();

create or replace function public.reviews_refresh_rating() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_product uuid := coalesce(new.product_id, old.product_id);
  v_avg numeric;
  v_count int;
begin
  select coalesce(round(avg(rating)::numeric, 2), 0), count(*)
    into v_avg, v_count
    from public.reviews where product_id = v_product and status = 'visible';
  perform public.bump_product_counters(v_product, 0, v_avg, v_count);
  return null;
end $$;

create trigger reviews_refresh_rating
  after insert or update or delete on public.reviews
  for each row execute function public.reviews_refresh_rating();
