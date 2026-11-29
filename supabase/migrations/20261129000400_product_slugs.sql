begin;

create function public.nn_product_slug(name text)
returns text language sql immutable strict set search_path = ''
as $$
  select trim(both '-' from regexp_replace(
    translate(lower(name), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'),
    '[^a-z0-9]+', '-', 'g'
  ));
$$;

alter table public.nn_products add column slug text, add column name_key text;

with normalized as (
  select id, public.nn_product_slug(coalesce(data->>'name', '')) as name_key,
     case when id = 'catalog-chop-boca' then 'chop-de-boca'
          else coalesce(nullif(public.nn_product_slug(data->>'name'), ''), 'producto') end as base_slug
  from public.nn_products
), ranked as (
  select *,
    row_number() over (partition by base_slug order by (id = 'catalog-chop-boca') desc, id) as slug_rank,
    row_number() over (partition by name_key order by id) as name_rank
  from normalized
)
update public.nn_products p
set slug = case when r.slug_rank = 1 then r.base_slug else r.base_slug || '--' || p.id end,
    name_key = case when r.name_rank = 1 then nullif(r.name_key, '') end
from ranked r where p.id = r.id;

alter table public.nn_products
  alter column slug set not null,
  add constraint nn_products_slug_key unique (slug),
  add constraint nn_products_name_key_key unique (name_key);

create function public.nn_set_product_slug()
returns trigger language plpgsql set search_path = ''
as $$
declare
  normalized text := public.nn_product_slug(coalesce(new.data->>'name', ''));
begin
  if tg_op = 'UPDATE' then
    new.slug := old.slug;
    if normalized = public.nn_product_slug(coalesce(old.data->>'name', '')) then
      new.name_key := old.name_key;
      return new;
    end if;
  else
    new.slug := normalized;
  end if;

  if normalized = '' then
    raise exception 'NN_INVALID_PRODUCT_NAME' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.nn_products p where p.id <> new.id
      and (p.slug = normalized or public.nn_product_slug(p.data->>'name') = normalized)
  ) then
    raise exception 'NN_DUPLICATE_PRODUCT_NAME' using errcode = '23505';
  end if;
  new.name_key := normalized;
  return new;
end;
$$;

create trigger nn_set_product_slug
before insert or update on public.nn_products
for each row execute function public.nn_set_product_slug();

create or replace function public.nn_catalog()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.name) from public.nn_categories c where c.published), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'slug', p.slug, 'category_id', p.category_id, 'name', p.data->'name',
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

commit;
