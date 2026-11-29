begin;

create or replace function public.nn_catalog()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.name) from public.nn_categories c where c.published), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'category_id', p.category_id, 'name', p.data->'name',
        'description', p.data->'description', 'images', coalesce(p.data->'images', '[]'),
        'sale_price', p.data->'sale_price', 'variants', coalesce((
          select jsonb_agg(jsonb_build_object('id', entry->'id', 'name', entry->'name', 'price', entry->'price') order by position)
          from jsonb_array_elements(coalesce(p.data->'variants', '[]')) with ordinality as variants(entry, position)
        ), '[]'),
        'available', coalesce(p.data->>'available', 'true') = 'true'
      ) order by p.data->>'name')
      from public.nn_products p join public.nn_categories c on c.id = p.category_id
      where p.published and c.published
    ), '[]'::jsonb)
  );
$$;

create or replace function public.nn_checkout(request_id uuid, customer text, phone text, notes text, lines jsonb)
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
    cost := (product->>'unit_cost')::numeric;
    if jsonb_array_length(coalesce(product->'variants','[]')) > 0 then
      select value into variant from jsonb_array_elements(product->'variants')
        where value->>'id' = line->>'variantId';
      if not found then raise exception 'CATALOG_CHANGED'; end if;
      name := name || ' · ' || (variant->>'name');
      price := (variant->>'price')::numeric;
      if variant ? 'unit_cost' then cost := (variant->>'unit_cost')::numeric; end if;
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

commit;
