begin;

create table public.nn_customers (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (btrim(first_name) <> ''),
  last_name text,
  phone text not null,
  type text not null default 'PARTICULAR' check (type in ('PARTICULAR', 'RESELLER')),
  age integer check (age between 0 and 130),
  address text,
  notes text,
  alias text,
  created_at timestamptz not null default now(),
  archived_at timestamptz
);

create function public.nn_customer_phone(phone text)
returns text language sql immutable strict set search_path = ''
as $$
  select regexp_replace(regexp_replace(phone, '[^0-9]', '', 'g'), '^(549|54)([0-9]{10})$', '\2');
$$;

alter table public.nn_customers
  add constraint nn_customer_valid_phone check (length(public.nn_customer_phone(phone)) between 7 and 15);
create unique index nn_customers_phone_key on public.nn_customers (public.nn_customer_phone(phone));
alter table public.nn_customers enable row level security;
revoke all on public.nn_customers from public, anon, authenticated;
grant select, insert, update on public.nn_customers to authenticated;
create policy admin_customers on public.nn_customers for all to authenticated
using (auth.jwt()->'app_metadata'->>'role' = 'admin')
with check (auth.jwt()->'app_metadata'->>'role' = 'admin');

alter table public.nn_orders add column customer_id uuid references public.nn_customers(id) on delete restrict;
create index nn_orders_customer_id on public.nn_orders(customer_id);

-- Legacy orders preserve their recorded name as entered. Only unambiguous phones are linked.
with candidates as (
  select public.nn_customer_phone(data->>'customer_phone') as phone_key,
    min(btrim(data->>'customer_name')) as name, min(btrim(data->>'customer_phone')) as phone
  from public.nn_orders
  where length(public.nn_customer_phone(data->>'customer_phone')) between 7 and 15
    and btrim(data->>'customer_name') <> ''
    and (data->>'source' is distinct from 'CATALOG' or data->>'status' in ('PENDING','CONFIRMED','COMPLETED'))
  group by public.nn_customer_phone(data->>'customer_phone')
  having count(distinct lower(btrim(data->>'customer_name'))) = 1
)
insert into public.nn_customers(first_name, phone)
select name, phone from candidates;

update public.nn_orders o set customer_id = c.id
from public.nn_customers c
where public.nn_customer_phone(o.data->>'customer_phone') = public.nn_customer_phone(c.phone)
  and lower(btrim(o.data->>'customer_name')) = lower(c.first_name)
  and (o.data->>'source' is distinct from 'CATALOG' or o.data->>'status' in ('PENDING','CONFIRMED','COMPLETED'));

create function public.nn_link_order_customer()
returns trigger language plpgsql set search_path = ''
as $$
declare
  phone_input text := btrim(new.data->>'customer_phone');
  name_input text := btrim(new.data->>'customer_name');
  eligible boolean;
begin
  if new.customer_id is not null then return new; end if;
  if tg_op = 'INSERT' then
    if new.data->>'source' = 'CATALOG' then
      select c.id into new.customer_id from public.nn_customers c
      where public.nn_customer_phone(c.phone) = public.nn_customer_phone(phone_input);
      return new;
    end if;
    eligible := new.data->>'source' = 'PANEL';
  else
    eligible := new.data->>'source' = 'CATALOG'
      and (old.data->>'status' = 'UNCONFIRMED' or old.data->>'status' = 'REJECTED')
      and new.data->>'status' in ('PENDING','CONFIRMED','COMPLETED');
  end if;

  if eligible and coalesce(name_input, '') <> ''
    and length(public.nn_customer_phone(phone_input)) between 7 and 15 then
    insert into public.nn_customers(first_name, last_name, phone)
    values (coalesce(nullif(btrim(new.data->>'customer_first_name'), ''), name_input),
      nullif(btrim(new.data->>'customer_last_name'), ''), phone_input)
    on conflict ((public.nn_customer_phone(phone))) do nothing;
    select c.id into new.customer_id from public.nn_customers c
    where public.nn_customer_phone(c.phone) = public.nn_customer_phone(phone_input);
  end if;
  return new;
end;
$$;

create trigger nn_link_order_customer before insert or update on public.nn_orders
for each row execute function public.nn_link_order_customer();

commit;
