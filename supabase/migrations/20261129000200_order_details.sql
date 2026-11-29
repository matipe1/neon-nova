begin;

create sequence public.nn_order_reference_seq;

alter table public.nn_orders
  add column reference text not null default ('NN-' || nextval('public.nn_order_reference_seq')::text) unique,
  add column checkout_details_signature text,
  add column submitted_name text,
  add column submitted_phone text,
  add column customer_notes text,
  add column internal_notes text,
  add column delivery_preference text,
  add column payment_preference text,
  add column source text,
  add column status text,
  add column is_paid boolean not null default false,
  add column paid_at timestamptz,
  add column created_at timestamptz not null default now(),
  add column updated_at timestamptz not null default now(),
  add column total_price numeric,
  add column total_cost numeric;

grant usage on sequence public.nn_order_reference_seq to authenticated;

create table public.nn_order_items (
  order_id uuid not null references public.nn_orders(id) on delete cascade,
  id text not null,
  position integer not null,
  product_id text,
  variant_id text,
  item_name text not null,
  quantity integer not null,
  unit_sale_price numeric not null,
  unit_cost numeric,
  notes text,
  calculation_snapshot jsonb,
  primary key (order_id, id)
);

alter table public.nn_order_items enable row level security;
revoke all on public.nn_order_items from public, anon, authenticated;
grant select on public.nn_order_items to authenticated;
create policy admin_order_items on public.nn_order_items for select to authenticated
using (auth.jwt()->'app_metadata'->>'role' = 'admin');

-- The existing checkout and order editor still write the legacy document.
-- Project it transactionally so old deployments remain compatible during rollout.
create function public.nn_project_order_fields()
returns trigger language plpgsql set search_path = ''
as $$
declare
  notes text := nullif(new.data->>'customer_notes', '');
begin
  new.submitted_name := new.data->>'customer_name';
  new.submitted_phone := new.data->>'customer_phone';
  new.source := new.data->>'source';
  new.status := new.data->>'status';
  new.is_paid := coalesce((new.data->>'is_paid')::boolean, false);
  new.paid_at := case when new.is_paid then (new.data->>'paid_at')::timestamptz end;
  new.created_at := coalesce((new.data->>'created_at')::timestamptz, new.created_at);
  new.updated_at := coalesce((new.data->>'updated_at')::timestamptz, new.updated_at);
  new.total_price := (new.data->>'total_price')::numeric;
  new.total_cost := (new.data->>'total_cost')::numeric;
  new.delivery_preference := nullif(new.data->>'delivery_preference', '');
  new.payment_preference := nullif(new.data->>'payment_preference', '');
  if new.source = 'CATALOG' and not (new.data ? 'delivery_preference') then
    new.delivery_preference := substring(notes from '^Entrega preferida: (Retiro|Envío)(?:\n|$)');
    if new.delivery_preference is not null then notes := regexp_replace(notes, '^Entrega preferida: (Retiro|Envío)(\n|$)', ''); end if;
    new.payment_preference := substring(notes from '^Pago preferido: (Transferencia|Efectivo)(?:\n|$)');
    if new.payment_preference is not null then notes := regexp_replace(notes, '^Pago preferido: (Transferencia|Efectivo)(\n|$)', ''); end if;
  end if;
  new.customer_notes := case when new.source = 'CATALOG' then nullif(notes, '') end;
  new.internal_notes := coalesce(new.data->>'internal_notes', case when new.source is distinct from 'CATALOG' then notes end);
  return new;
end;
$$;

create trigger nn_project_order_fields before insert or update of data on public.nn_orders
for each row execute function public.nn_project_order_fields();

create function public.nn_project_order_items()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.data->'items' is not distinct from new.data->'items'
    and exists (select 1 from public.nn_order_items where order_id = new.id) then return new; end if;

  delete from public.nn_order_items where order_id = new.id;
  insert into public.nn_order_items (
    order_id, id, position, product_id, variant_id, item_name, quantity, unit_sale_price, unit_cost, notes, calculation_snapshot
  )
  select new.id, item->>'id', ordinality::integer, item->>'product_id', nullif(item->>'variant_id', ''),
    item->>'item_name', (item->>'quantity')::integer, (item->>'unit_sale_price')::numeric,
    (item->>'unit_cost')::numeric, item->>'notes', item->'calculation_snapshot'
  from jsonb_array_elements(coalesce(new.data->'items', '[]'::jsonb)) with ordinality as entries(item, ordinality);
  return new;
end;
$$;

create trigger nn_project_order_items after insert or update of data on public.nn_orders
for each row execute function public.nn_project_order_items();

update public.nn_orders set data = data;

-- Keep the original checkout validations and idempotent save. The structured
-- endpoint exposes only the public receipt and records the preferences separately.
create function public.nn_checkout_details(request_id uuid, customer text, phone text, notes text, lines jsonb,
  delivery text, payment text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  receipt jsonb;
  public_reference text;
  saved_signature text;
  signature text;
begin
  if coalesce(delivery, '') not in ('','Retiro','Envío')
    or coalesce(payment, '') not in ('','Transferencia','Efectivo')
    or coalesce(length(notes), 0) > 400 then raise exception 'INVALID_CHECKOUT'; end if;
  receipt := public.nn_checkout(request_id, customer, phone, concat_ws(E'\n',
    case when nullif(delivery, '') is not null then 'Entrega preferida: ' || delivery end,
    case when nullif(payment, '') is not null then 'Pago preferido: ' || payment end,
    nullif(notes, '')), lines);
  signature := encode(sha256(convert_to(jsonb_build_array(delivery, payment, notes)::text, 'UTF8')), 'hex');
  select o.reference, o.checkout_details_signature into public_reference, saved_signature
  from public.nn_orders o where o.id = request_id;
  if saved_signature is not null and saved_signature <> signature then raise exception 'INVALID_CHECKOUT'; end if;
  update public.nn_orders o
  set checkout_details_signature = signature,
    data = o.data || jsonb_build_object('delivery_preference', nullif(delivery, ''),
    'payment_preference', nullif(payment, ''), 'customer_notes', coalesce(notes, ''))
  where o.id = request_id and o.checkout_details_signature is null;
  return jsonb_build_object('reference', public_reference, 'total', receipt->'total');
end;
$$;

revoke all on function public.nn_project_order_items(), public.nn_checkout_details(uuid,text,text,text,jsonb,text,text) from public;
grant execute on function public.nn_checkout_details(uuid,text,text,text,jsonb,text,text) to anon, authenticated;

commit;
