begin;

create table public.nn_categories (
  id uuid primary key,
  name text not null check (length(trim(name)) between 1 and 100),
  image text,
  published boolean not null default true
);
create unique index nn_category_name on public.nn_categories (lower(trim(name)));

create table public.nn_products (
  id text primary key,
  category_id uuid references public.nn_categories(id) on delete set null,
  published boolean not null default false,
  data jsonb not null
);
create index nn_products_category on public.nn_products(category_id);

create table public.nn_orders (
  id uuid primary key,
  data jsonb not null,
  checkout_signature text,
  checkout_total numeric
);

alter table public.nn_categories enable row level security;
alter table public.nn_products enable row level security;
alter table public.nn_orders enable row level security;

revoke all on public.nn_categories, public.nn_products, public.nn_orders from public, anon, authenticated;
grant select, insert, update, delete on public.nn_categories, public.nn_products, public.nn_orders to authenticated;
create policy admin_categories on public.nn_categories for all to authenticated
using (auth.jwt()->'app_metadata'->>'role' = 'admin') with check (auth.jwt()->'app_metadata'->>'role' = 'admin');
create policy admin_products on public.nn_products for all to authenticated
using (auth.jwt()->'app_metadata'->>'role' = 'admin') with check (auth.jwt()->'app_metadata'->>'role' = 'admin');
create policy admin_orders on public.nn_orders for all to authenticated
using (auth.jwt()->'app_metadata'->>'role' = 'admin') with check (auth.jwt()->'app_metadata'->>'role' = 'admin');

create function public.nn_catalog()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.name) from public.nn_categories c where c.published), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'category_id', p.category_id, 'name', p.data->'name',
        'description', p.data->'description', 'images', coalesce(p.data->'images', '[]'),
        'sale_price', p.data->'sale_price', 'variants', coalesce(p.data->'variants', '[]'),
        'available', coalesce(p.data->>'available', 'true') = 'true'
      ) order by p.data->>'name')
      from public.nn_products p join public.nn_categories c on c.id = p.category_id
      where p.published and c.published
    ), '[]'::jsonb)
  );
$$;

create function public.nn_checkout(request_id uuid, customer text, phone text, notes text, lines jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  saved_signature text;
  saved_total numeric;
  signature text;
  line jsonb;
  product jsonb;
  variant jsonb;
  items jsonb := '[]';
  name text;
  price numeric;
  cost numeric;
  quantity integer;
  total numeric := 0;
  total_cost numeric := 0;
  submitted_at timestamptz := clock_timestamp();
  digits text := regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g');
begin
  if request_id is null then raise exception 'INVALID_CHECKOUT'; end if;

  if coalesce(length(trim(customer)), 0) not between 2 and 100
    or coalesce(phone, '') !~ '^\+?[0-9 ().-]+$' or length(digits) not between 10 and 15
    or coalesce(length(notes),0) > 500
    or jsonb_typeof(lines) is distinct from 'array'
  then raise exception 'INVALID_CHECKOUT'; end if;
  if jsonb_array_length(lines) not between 1 and 30 then raise exception 'INVALID_CHECKOUT'; end if;
  signature := encode(sha256(convert_to(jsonb_build_array(customer, phone, notes, lines)::text, 'UTF8')), 'hex');
  perform pg_advisory_xact_lock(hashtextextended(request_id::text, 0));
  select o.checkout_signature, o.checkout_total into saved_signature, saved_total from public.nn_orders o where id = request_id;
  if found then
    if saved_signature is distinct from signature then raise exception 'INVALID_CHECKOUT'; end if;
    return jsonb_build_object('id', request_id, 'total', saved_total);
  end if;


  for line in select value from jsonb_array_elements(lines) loop
    if coalesce(line->>'quantity','') !~ '^[1-9][0-9]?$'
      or coalesce(length(line->>'notes'),0) > 150
      or coalesce(line->>'price','') !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$'
    then raise exception 'INVALID_CHECKOUT'; end if;
    quantity := (line->>'quantity')::integer;

    select p.data into product from public.nn_products p
    join public.nn_categories c on c.id = p.category_id
    where p.id = line->>'productId' and p.published and c.published
      and coalesce(p.data->>'available','true') = 'true'
    for share of p, c;
    if not found then raise exception 'CATALOG_CHANGED'; end if;
    name := product->>'name';
    price := (product->>'sale_price')::numeric;
    cost := coalesce((product->>'unit_cost')::numeric, 0);
    if jsonb_array_length(coalesce(product->'variants','[]')) > 0 then
      select value into variant from jsonb_array_elements(product->'variants')
        where value->>'id' = line->>'variantId';
      if not found then raise exception 'CATALOG_CHANGED'; end if;
      name := name || ' · ' || (variant->>'name');
      price := (variant->>'price')::numeric;
    elsif coalesce(line->>'variantId','') <> '' then
      raise exception 'CATALOG_CHANGED';
    end if;
    if price is null or price <= 0 or price <> (line->>'price')::numeric then
      raise exception 'CATALOG_CHANGED';
    end if;

    total := total + price * quantity;
    total_cost := total_cost + cost * quantity;
    items := items || jsonb_build_array(jsonb_build_object(
      'id', gen_random_uuid(), 'order_id', request_id, 'product_id', line->>'productId',
      'variant_id', line->>'variantId', 'item_name', name, 'quantity', quantity,
      'unit_cost', cost, 'unit_sale_price', price, 'notes', trim(coalesce(line->>'notes',''))
    ));
  end loop;

  insert into public.nn_orders (id, checkout_signature, checkout_total, data) values (request_id, signature, total, jsonb_build_object(
    'id', request_id, 'source', 'CATALOG', 'status', 'UNCONFIRMED', 'is_paid', false,
    'customer_name', trim(customer), 'customer_phone', trim(phone), 'customer_notes', trim(coalesce(notes,'')),
    'items', items, 'total_price', total, 'total_cost', total_cost,
    'created_at', submitted_at, 'updated_at', submitted_at
  ));
  return jsonb_build_object('id', request_id, 'total', total);
end;
$$;

revoke all on function public.nn_catalog(), public.nn_checkout(uuid,text,text,text,jsonb) from public;
grant execute on function public.nn_catalog(), public.nn_checkout(uuid,text,text,text,jsonb) to anon, authenticated;

insert into public.nn_categories (id,name) values ('cad00000-0000-4000-8000-000000000001','Vasos');
insert into public.nn_products (id,category_id,published,data) values
('catalog-chop-boca','cad00000-0000-4000-8000-000000000001',true,
 '{"name":"Chop de Boca · 700 cc","description":"700 cc, vaso de aluminio y exterior impreso en 3D con escudo en relieve.","sale_price":0,"unit_cost":0,"stock_quantity":0,"min_stock_alert":0,"tags":[],"images":[],"variants":[],"created_at":"2026-11-28T00:00:00Z","updated_at":"2026-11-28T00:00:00Z"}');

commit;
